import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../../src/main/db/database';
import { KoderRepositories } from '../../src/main/db/repositories';
import { ProcessTreeManager } from '../../src/main/koder/process-tree';
import { LocalScheduler, previewCron } from '../../src/main/scheduler/local-scheduler';
import { SECRET_KEYS, SecretStore } from '../../src/main/security/secret-store';

const tempDirs: string[] = [];

afterEach(() => {
  delete process.env['KODER_CLI_PATH'];
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function createSchedulerHarness() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-sched-'));
  tempDirs.push(dir);
  const wsDir = path.join(dir, 'repo');
  fs.mkdirSync(wsDir, { recursive: true });
  process.env['KODER_CLI_PATH'] = path.resolve(process.cwd(), 'tests/fixtures/mock-koder.mjs');

  const db = openDatabase(path.join(dir, 'sched.sqlite'));
  const repos = new KoderRepositories(db);
  const secretStore = new SecretStore(path.join(dir, 'sec.json'), {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from(s, 'utf8'),
    decryptString: (b) => b.toString('utf8'),
  });
  secretStore.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'sched_secret_token_99999');

  const processTree = new ProcessTreeManager();
  const logsDir = path.join(dir, 'logs');
  const scheduler = new LocalScheduler(repos, secretStore, processTree, logsDir);
  const ws = repos.createProject({ name: 'Sched WS', localPath: wsDir });
  return { dir, wsDir, db, repos, processTree, scheduler, ws };
}

describe('LocalScheduler (croner + Sleep/Wake + Single-Flight + Timeout)', () => {
  it('validates cron expressions and previews next 3 occurrences', () => {
    const valid = previewCron('*/15 * * * *', 'UTC', 3);
    expect(valid.valid).toBe(true);
    expect(valid.upcoming).toHaveLength(3);

    const invalid = previewCron('not-a-cron', 'UTC', 3);
    expect(invalid.valid).toBe(false);
    expect(invalid.upcoming).toEqual([]);
  });

  it('handles sleep/wake missed runs with skip (default) and run_once (no burst)', async () => {
    const h = createSchedulerHarness();

    const skipSched = h.scheduler.createSchedule({
      name: 'Skip Job',
      projectId: h.ws.id,
      prompt: 'Check status',
      cronExpr: '*/5 * * * *',
      missedPolicy: 'skip',
    });

    const onceSched = h.scheduler.createSchedule({
      name: 'RunOnce Job',
      projectId: h.ws.id,
      prompt: 'Daily summary',
      cronExpr: '*/5 * * * *',
      missedPolicy: 'run_once',
    });

    // Simulate OS sleeping for 3 hours (36 missed 5-minute ticks)
    const threeHoursAgo = Date.now() - 3 * 60 * 60 * 1000;
    h.repos.updateLocalSchedule({ id: skipSched.id, nextRunAt: threeHoursAgo });
    h.repos.updateLocalSchedule({ id: onceSched.id, nextRunAt: threeHoursAgo });

    const triggered = await h.scheduler.handleWakeOrStartup(Date.now());
    expect(triggered).toEqual([onceSched.id]);

    // Exactly ONE catch-up run for run_once (never 36 burst runs) and ZERO for skip
    expect(h.repos.listScheduleRuns(skipSched.id)).toHaveLength(0);
    const onceRuns = h.repos.listScheduleRuns(onceSched.id);
    expect(onceRuns).toHaveLength(1);
    expect(onceRuns[0].status).toBe('completed');

    // Both schedules' nextRunAt advanced into the future
    expect(h.repos.getLocalSchedule(skipSched.id)!.nextRunAt!).toBeGreaterThan(Date.now() - 1000);
    expect(h.repos.getLocalSchedule(onceSched.id)!.nextRunAt!).toBeGreaterThan(Date.now() - 1000);

    h.scheduler.stop();
    await h.processTree.killAll();
    h.db.close();
  });

  it('enforces single-flight lock and kills timed-out jobs cleanly with secret redaction', async () => {
    const h = createSchedulerHarness();

    const slowSched = h.scheduler.createSchedule({
      name: 'Slow Timeout Job',
      projectId: h.ws.id,
      prompt: 'TRIGGER_SLOW',
      cronExpr: '0 * * * *',
      timeoutSec: 1,
    });

    // Start first run and trigger a concurrent run immediately (single-flight lock)
    const firstPromise = h.scheduler.executeSchedule(slowSched.id, true);
    await new Promise((r) => setTimeout(r, 80));
    const concurrentResult = await h.scheduler.executeSchedule(slowSched.id, true);
    expect(concurrentResult.status).toBe('skipped');

    const firstResult = await firstPromise;
    expect(firstResult.status).toBe('timed_out');
    expect(h.processTree.hasActive()).toBe(false);

    // Verify secret redaction in headless schedule logs
    const leakSched = h.scheduler.createSchedule({
      name: 'Secret Log Check',
      projectId: h.ws.id,
      prompt: 'TRIGGER_SECRET_LEAK',
      cronExpr: '0 * * * *',
      timeoutSec: 10,
    });
    const leakRun = await h.scheduler.executeSchedule(leakSched.id, true);
    expect(leakRun.status).toBe('completed');
    const logContent = fs.readFileSync(leakRun.logPath!, 'utf8');
    expect(logContent).not.toContain('sched_secret_token_99999');
    expect(logContent).toContain('[REDACTED]');

    h.scheduler.stop();
    h.db.close();
  });

  it('releases the lock when the schedule is deleted while it runs, and when its log cannot be written', async () => {
    const h = createSchedulerHarness();
    const input = { projectId: h.ws.id, prompt: 'TRIGGER_SLOW', cronExpr: '0 * * * *', timeoutSec: 1 };
    const deleted = h.scheduler.createSchedule({ name: 'Deleted', ...input });
    const run = h.scheduler.executeSchedule(deleted.id);
    h.scheduler.deleteSchedule(deleted.id);
    expect((await run).status).toBe('timed_out');
    expect(h.scheduler.hasActiveRuns()).toBe(false);

    const noLog = h.scheduler.createSchedule({ name: 'No log', ...input, prompt: 'hi', timeoutSec: 10 });
    fs.rmSync(path.join(h.dir, 'logs'), { recursive: true });
    const finished = await h.scheduler.executeSchedule(noLog.id);
    expect([finished.status, finished.logPath]).toEqual(['completed', null]);
    expect(h.scheduler.hasActiveRuns()).toBe(false);
    h.scheduler.stop();
    h.db.close();
  });

  it('marks the run failed when a run throws before the process starts', async () => {
    const h = createSchedulerHarness();
    const sched = h.scheduler.createSchedule({
      name: 'Broken',
      projectId: h.ws.id,
      prompt: 'hi',
      cronExpr: '0 * * * *',
    });
    const spy = vi.spyOn(h.repos, 'getAppSettings').mockImplementation(() => {
      throw new Error('settings unavailable');
    });
    await expect(h.scheduler.executeSchedule(sched.id, true)).rejects.toThrow('settings unavailable');
    spy.mockRestore();
    const runs = h.repos.listScheduleRuns(sched.id);
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('failed');
    expect(runs[0].errorText).toContain('settings unavailable');
    expect(h.scheduler.hasActiveRuns()).toBe(false);
    h.scheduler.stop();
    h.db.close();
  });
});
