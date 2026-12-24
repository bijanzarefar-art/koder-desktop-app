import { resolveResources } from '../../shared/resources';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Cron } from 'croner';
import type {
  CreateLocalScheduleInput,
  LocalScheduleRecord,
  ProjectRecord,
  ScheduleRunRecord,
  ScheduleRunStatus,
  UpdateLocalScheduleInput,
} from '../../shared/types';
import type { ScheduleStore, SettingsStore, ProjectLookup } from '../ports/stores';
import { HOME_PROJECT_CODE_ERROR, isHomeDirectory, resolveKoderEntry } from '../koder/paths';
import { buildKoderArgs } from '../koder/permission-gate';
import { ProcessTreeManager } from '../koder/process-tree';
import { StreamJsonParser } from '../koder/stream-parser';
import { redactSecrets, SECRET_KEYS, type SecretStore } from '../security/secret-store';

export function previewCron(
  cronExpr: string,
  timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  count = 3,
): { valid: boolean; upcoming: string[]; error?: string } {
  try {
    const job = new Cron(cronExpr, { timezone, paused: true });
    const dates = job.nextRuns(count);
    job.stop();
    return {
      valid: true,
      upcoming: dates.map((d) => d.toISOString()),
    };
  } catch (err) {
    return {
      valid: false,
      upcoming: [],
      error: err instanceof Error ? err.message : 'Invalid cron expression',
    };
  }
}

export function computeNextRunAt(
  cronExpr: string,
  timezone: string,
  fromDate: Date = new Date(),
): number | null {
  try {
    const job = new Cron(cronExpr, { timezone, paused: true });
    const next = job.nextRun(fromDate);
    job.stop();
    return next ? next.getTime() : null;
  } catch {
    return null;
  }
}

export interface LocalSchedulerCallbacks {
  onScheduleUpdated?: () => void;
  onNotify?: (title: string, body: string) => void;
}

/** A run nobody awaits (cron, startup) must not become an unhandled rejection. */
export function logRunError(err: unknown): void {
  console.error('Local schedule run failed:', err);
}

export class LocalScheduler {
  private readonly jobs = new Map<string, Cron>();
  private readonly runningScheduleIds = new Set<string>();
  private pausedAll = false;

  constructor(
    private readonly repos: ScheduleStore & SettingsStore & ProjectLookup,
    private readonly secretStore: SecretStore,
    private readonly processTree: ProcessTreeManager,
    private readonly logsDir: string,
    private readonly callbacks: LocalSchedulerCallbacks = {},
  ) {
    fs.mkdirSync(this.logsDir, { recursive: true });
    this.pausedAll = this.repos.getAppSettings().trayPaused;
  }

  hasActiveRuns(): boolean {
    return this.runningScheduleIds.size > 0;
  }

  isPausedAll(): boolean {
    return this.pausedAll;
  }

  setPausedAll(paused: boolean): void {
    this.pausedAll = paused;
    this.repos.saveAppSettings({ trayPaused: paused });
    this.syncAllJobs();
    this.callbacks.onScheduleUpdated?.();
  }

  start(): void {
    this.syncAllJobs();
    this.handleWakeOrStartup(Date.now()).catch(logRunError);
  }

  stop(): void {
    for (const job of this.jobs.values()) {
      job.stop();
    }
    this.jobs.clear();
  }

  syncAllJobs(): void {
    for (const job of this.jobs.values()) {
      job.stop();
    }
    this.jobs.clear();

    if (this.pausedAll) return;

    for (const sched of this.repos.listLocalSchedules()) {
      if (!sched.enabled) continue;
      this.armSchedule(sched);
    }
  }

  private armSchedule(sched: LocalScheduleRecord): void {
    try {
      const job = new Cron(
        sched.cronExpr,
        { timezone: sched.timezone },
        () => {
          this.executeSchedule(sched.id, false).catch(logRunError);
        },
      );
      this.jobs.set(sched.id, job);
      const next = job.nextRun();
      this.repos.updateLocalSchedule({
        id: sched.id,
        nextRunAt: next ? next.getTime() : null,
      });
    } catch {
      // Invalid cron stored; skip arming
    }
  }

  createSchedule(input: CreateLocalScheduleInput): LocalScheduleRecord {
    const tz = input.timezone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    const preview = previewCron(input.cronExpr, tz, 1);
    if (!preview.valid) {
      throw new Error(preview.error ?? 'Invalid cron expression');
    }
    const nextRunAt = computeNextRunAt(input.cronExpr, tz);
    const created = this.repos.createLocalSchedule({ ...input, timezone: tz, nextRunAt });
    this.syncAllJobs();
    this.callbacks.onScheduleUpdated?.();
    return created;
  }

  updateSchedule(input: UpdateLocalScheduleInput): LocalScheduleRecord {
    const current = this.repos.getLocalSchedule(input.id);
    if (!current) {
      throw new Error(`Schedule not found: ${input.id}`);
    }
    const cronExpr = input.cronExpr ?? current.cronExpr;
    const timezone = input.timezone ?? current.timezone;
    const preview = previewCron(cronExpr, timezone, 1);
    if (!preview.valid) {
      throw new Error(preview.error ?? 'Invalid cron expression');
    }
    const nextRunAt = computeNextRunAt(cronExpr, timezone);
    const updated = this.repos.updateLocalSchedule({ ...input, nextRunAt });
    this.syncAllJobs();
    this.callbacks.onScheduleUpdated?.();
    return updated;
  }

  deleteSchedule(id: string): void {
    this.repos.deleteLocalSchedule(id);
    this.syncAllJobs();
    this.callbacks.onScheduleUpdated?.();
  }

  /**
   * Handles OS sleep/wake (`powerMonitor.on('resume')`) or app startup catch-up:
   * - `skip`: advances `nextRunAt` to the next future occurrence without running missed jobs.
   * - `run_once`: executes at most ONE catch-up run regardless of how many ticks elapsed (never burst-runs),
   *   then advances `nextRunAt` to the next future occurrence.
   */
  async handleWakeOrStartup(nowMs = Date.now()): Promise<string[]> {
    if (this.pausedAll) return [];
    const triggeredIds: string[] = [];
    const schedules = this.repos.listLocalSchedules();

    for (const sched of schedules) {
      if (!sched.enabled || sched.nextRunAt === null) continue;
      if (sched.nextRunAt > nowMs) continue;

      const futureNext = computeNextRunAt(sched.cronExpr, sched.timezone, new Date(nowMs));
      this.repos.updateLocalSchedule({ id: sched.id, nextRunAt: futureNext });

      if (sched.missedPolicy === 'run_once') {
        triggeredIds.push(sched.id);
        // One schedule that cannot run must not hold back the others.
        await this.executeSchedule(sched.id, true).catch(logRunError);
      }
    }

    if (triggeredIds.length > 0) {
      this.callbacks.onScheduleUpdated?.();
    }
    return triggeredIds;
  }

  async executeSchedule(scheduleId: string, manualOrCatchup = false): Promise<ScheduleRunRecord> {
    const sched = this.repos.getLocalSchedule(scheduleId);
    if (!sched) {
      throw new Error(`Schedule not found: ${scheduleId}`);
    }

    // Single-flight lock per schedule
    if (this.runningScheduleIds.has(scheduleId)) {
      const skipped = this.repos.createScheduleRun({
        scheduleId,
        status: 'skipped',
      });
      return this.repos.finishScheduleRun(skipped.id, {
        status: 'skipped',
        summary: 'Skipped because a previous run is still active (single-flight lock)',
      });
    }

    const project = this.repos.getProject(sched.projectId);
    const projectPath = project?.localPath ?? os.tmpdir();
    if (project && isHomeDirectory(project.localPath)) {
      const failed = this.repos.createScheduleRun({ scheduleId, status: 'failed' });
      return this.repos.finishScheduleRun(failed.id, {
        status: 'failed',
        errorText: HOME_PROJECT_CODE_ERROR,
      });
    }
    if (!fs.existsSync(projectPath)) {
      const failed = this.repos.createScheduleRun({ scheduleId, status: 'failed' });
      return this.repos.finishScheduleRun(failed.id, {
        status: 'failed',
        errorText: `Project path does not exist: ${projectPath}`,
      });
    }

    this.runningScheduleIds.add(scheduleId);
    try {
      return await this.runLocked(sched, project, projectPath, manualOrCatchup);
    } finally {
      this.runningScheduleIds.delete(scheduleId);
      this.callbacks.onScheduleUpdated?.();
    }
  }

  /** One run of a schedule whose lock the caller holds. */
  private async runLocked(
    sched: LocalScheduleRecord,
    project: ProjectRecord | null,
    projectPath: string,
    manualOrCatchup: boolean,
  ): Promise<ScheduleRunRecord> {
    const runRecord = this.repos.createScheduleRun({ scheduleId: sched.id, status: 'running' });
    let settled = false;
    try {
      const logPath = path.join(this.logsDir, `${runRecord.id}.log`);
      this.callbacks.onScheduleUpdated?.();

      const koderEntry = resolveKoderEntry();
      const settings = this.repos.getAppSettings();
      const token = this.secretStore.getSecret(SECRET_KEYS.FOLDRUN_TOKEN);
      const args = buildKoderArgs({
        projectPath,
        mode: 'local',
        permissionPolicy: sched.permissionPolicy,
        resourcePreset: resolveResources(project?.resourcePreset, settings),
        localOnly: project?.localOnly ?? false,
        headlessPrompt: sched.prompt,
      });

      const env: NodeJS.ProcessEnv = {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        FOLDRUN_URL: settings.serverUrl,
        ...(token ? { FOLDRUN_TOKEN: token } : {}),
      };

      const cmd = koderEntry === 'koder' ? 'koder' : process.execPath;
      const fullArgs = koderEntry === 'koder' ? args : [koderEntry, ...args];
      const child = this.processTree.spawnDetachedGroup(cmd, fullArgs, { cwd: projectPath, env });

      const parser = new StreamJsonParser();
      const logChunks: string[] = [];
      let finalSummary = '';
      let timedOut = false;

      const timeoutMs = Math.max(1, sched.timeoutSec) * 1000;
      const timer = setTimeout(() => {
        timedOut = true;
        void this.processTree.killProcessTree(child.pid);
      }, timeoutMs);

      child.stdout?.on('data', (chunk: string) => {
        const text = redactSecrets(chunk, this.secretStore.listAllSecretValues());
        logChunks.push(text);
        for (const ev of parser.push(chunk)) {
          if (ev.type === 'message') {
            finalSummary = ev.text;
          } else if (ev.type === 'result') {
            finalSummary = ev.result || finalSummary;
          }
        }
      });

      child.stderr?.on('data', (chunk: string) => {
        logChunks.push(
          `[stderr] ${redactSecrets(chunk, this.secretStore.listAllSecretValues())}`,
        );
      });

      const exitCode = await new Promise<number>((resolve) => {
        child.once('close', (code) => resolve(code ?? 1));
      });
      clearTimeout(timer);

      for (const ev of parser.flush()) {
        if (ev.type === 'result' && ev.result) {
          finalSummary = ev.result;
        }
      }

      const fullLog = redactSecrets(logChunks.join(''), this.secretStore.listAllSecretValues());
      let logSaved = true;
      try {
        fs.writeFileSync(logPath, fullLog, 'utf8');
      } catch {
        logSaved = false; // a full disk loses the log, not the run's result
      }

      const status: ScheduleRunStatus = timedOut
        ? 'timed_out'
        : exitCode === 0
          ? 'completed'
          : 'failed';

      // Read again: the person may have changed or deleted the schedule while it ran.
      const current = this.repos.getLocalSchedule(sched.id);
      if (!current) return { ...runRecord, status };
      if (!manualOrCatchup) {
        const nextRunAt = computeNextRunAt(current.cronExpr, current.timezone);
        this.repos.updateLocalSchedule({ id: sched.id, nextRunAt });
      }

      const finished = this.repos.finishScheduleRun(runRecord.id, {
        status,
        summary: redactSecrets(finalSummary || `Exit code ${exitCode}`, this.secretStore.listAllSecretValues()),
        errorText:
          status === 'timed_out'
            ? `Timed out after ${sched.timeoutSec}s`
            : status === 'failed'
              ? `Exited with code ${exitCode}`
              : null,
        logPath: logSaved ? logPath : null,
      });
      settled = true;

      this.callbacks.onNotify?.(
        `Koder Schedule: ${sched.name}`,
        status === 'completed'
          ? finished.summary ?? 'Completed'
          : finished.errorText ?? `Status: ${status}`,
      );

      return finished;
    } catch (err) {
      if (!settled) {
        try {
          // The run row is already "running": close it so history does not keep a run that never ended.
          this.repos.finishScheduleRun(runRecord.id, {
            status: 'failed',
            errorText: err instanceof Error ? err.message : String(err),
            logPath: null,
          });
        } catch {
          // Keep the original error; the row keeps its last state.
        }
      }
      throw err;
    }
  }
}
