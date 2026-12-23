import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  AppSettings,
  CreateLocalScheduleInput,
  CreateProjectInput,
  LocalConnectorRecord,
  LocalScheduleRecord,
  McpTransport,
  MessageContentPayload,
  MessageRecord,
  MissedSchedulePolicy,
  PermissionPolicy,
  ResourcePreset,
  ScheduleRunRecord,
  ScheduleRunStatus,
  SessionMode,
  SessionRecord,
  ToolEventRecord,
  UpdateLocalScheduleInput,
  UpdateProjectInput,
  ProjectMode,
  ProjectRecord,
} from '../../shared/types';
import type { ScheduleStore, SessionStore, SettingsStore, ProjectLookup } from '../ports/stores';

interface ProjectRow {
  id: string;
  name: string;
  local_path: string;
  cloud_project: string | null;
  default_mode: ProjectMode;
  permission_policy: PermissionPolicy;
  resource_preset: ResourcePreset;
  local_only: number;
  allow_outside_sandbox: number;
  pinned: number;
  last_opened_at: number;
}

interface SessionRow {
  id: string;
  project_id: string | null;
  mode: SessionMode;
  title: string;
  koder_context_id: string | null;
  assistant_mode: number;
  crashed: number;
  created_at: number;
  updated_at: number;
}

interface MessageRow {
  id: string;
  session_id: string;
  role: 'user' | 'assistant' | 'system';
  content_json: string;
  tool_events_json: string;
  created_at: number;
}

interface LocalScheduleRow {
  id: string;
  name: string;
  project_id: string;
  prompt: string;
  cron_expr: string;
  timezone: string;
  permission_policy: PermissionPolicy;
  missed_policy: MissedSchedulePolicy;
  timeout_sec: number;
  enabled: number;
  next_run_at: number | null;
}

interface ScheduleRunRow {
  id: string;
  schedule_id: string;
  status: ScheduleRunStatus;
  started_at: number;
  finished_at: number | null;
  summary: string | null;
  log_path: string | null;
  error_text: string | null;
}

interface ConnectorRow {
  id: string;
  name: string;
  transport: McpTransport;
  target: string;
  args_json: string;
  env_keys_json: string;
  enabled: number;
  created_at: number;
}

function mapProject(row: ProjectRow): ProjectRecord {
  return {
    id: row.id,
    name: row.name,
    localPath: row.local_path,
    cloudProject: row.cloud_project,
    defaultMode: row.default_mode,
    permissionPolicy: row.permission_policy,
    resourcePreset: row.resource_preset,
    localOnly: row.local_only === 1,
    allowOutsideSandbox: row.allow_outside_sandbox !== 0,
    pinned: row.pinned === 1,
    lastOpenedAt: row.last_opened_at,
  };
}

function mapSession(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    mode: row.mode,
    title: row.title,
    koderContextId: row.koder_context_id,
    assistantMode: row.assistant_mode === 1,
    crashed: row.crashed === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessage(row: MessageRow): MessageRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role,
    content: JSON.parse(row.content_json) as MessageContentPayload,
    toolEvents: JSON.parse(row.tool_events_json) as ToolEventRecord[],
    createdAt: row.created_at,
  };
}

function mapSchedule(row: LocalScheduleRow): LocalScheduleRecord {
  return {
    id: row.id,
    name: row.name,
    projectId: row.project_id,
    prompt: row.prompt,
    cronExpr: row.cron_expr,
    timezone: row.timezone,
    permissionPolicy: row.permission_policy,
    missedPolicy: row.missed_policy,
    timeoutSec: row.timeout_sec,
    enabled: row.enabled === 1,
    nextRunAt: row.next_run_at,
  };
}

function mapScheduleRun(row: ScheduleRunRow): ScheduleRunRecord {
  return {
    id: row.id,
    scheduleId: row.schedule_id,
    status: row.status,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    summary: row.summary,
    logPath: row.log_path,
    errorText: row.error_text,
  };
}

function mapConnector(row: ConnectorRow): LocalConnectorRecord {
  return {
    id: row.id,
    name: row.name,
    transport: row.transport,
    target: row.target,
    args: JSON.parse(row.args_json) as string[],
    envKeys: JSON.parse(row.env_keys_json) as string[],
    enabled: row.enabled === 1,
    createdAt: row.created_at,
  };
}

export class KoderRepositories implements SettingsStore, ProjectLookup, SessionStore, ScheduleStore {
  constructor(private readonly db: Database.Database) {}

  // --- Projects ---
  listProjects(): ProjectRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM projects ORDER BY pinned DESC, last_opened_at DESC')
      .all() as ProjectRow[];
    return rows.map(mapProject);
  }

  getProject(id: string): ProjectRecord | null {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as
      | ProjectRow
      | undefined;
    return row ? mapProject(row) : null;
  }

  createProject(input: CreateProjectInput): ProjectRecord {
    const existing = this.db
      .prepare('SELECT * FROM projects WHERE local_path = ?')
      .get(input.localPath) as ProjectRow | undefined;
    if (existing) {
      const now = Date.now();
      this.db.prepare('UPDATE projects SET last_opened_at = ? WHERE id = ?').run(now, existing.id);
      return this.getProject(existing.id)!;
    }
    const id = randomUUID();
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO projects
        (id, name, local_path, cloud_project, default_mode, permission_policy, resource_preset, local_only, allow_outside_sandbox, pinned, last_opened_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.name,
        input.localPath,
        input.cloudProject ?? null,
        input.defaultMode ?? 'local',
        input.permissionPolicy ?? 'ask',
        input.resourcePreset ?? 'default',
        input.localOnly ? 1 : 0,
        input.allowOutsideSandbox === false ? 0 : 1,
        input.pinned ? 1 : 0,
        now,
      );
    return this.getProject(id)!;
  }

  updateProject(input: UpdateProjectInput): ProjectRecord {
    const current = this.getProject(input.id);
    if (!current) {
      throw new Error(`Project not found: ${input.id}`);
    }
    this.db
      .prepare(
        `UPDATE projects SET
          name = ?,
          cloud_project = ?,
          default_mode = ?,
          permission_policy = ?,
          resource_preset = ?,
          local_only = ?,
          allow_outside_sandbox = ?,
          pinned = ?,
          last_opened_at = ?
        WHERE id = ?`,
      )
      .run(
        input.name ?? current.name,
        input.cloudProject !== undefined ? input.cloudProject : current.cloudProject,
        input.defaultMode ?? current.defaultMode,
        input.permissionPolicy ?? current.permissionPolicy,
        input.resourcePreset ?? current.resourcePreset,
        input.localOnly !== undefined ? (input.localOnly ? 1 : 0) : current.localOnly ? 1 : 0,
        input.allowOutsideSandbox !== undefined
          ? input.allowOutsideSandbox
            ? 1
            : 0
          : current.allowOutsideSandbox
            ? 1
            : 0,
        input.pinned !== undefined ? (input.pinned ? 1 : 0) : current.pinned ? 1 : 0,
        Date.now(),
        input.id,
      );
    return this.getProject(input.id)!;
  }

  deleteProject(id: string): void {
    this.db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  }

  // --- Sessions ---
  listSessions(projectId?: string | null): SessionRecord[] {
    const rows = projectId
      ? (this.db
          .prepare('SELECT * FROM sessions WHERE project_id = ? ORDER BY updated_at DESC')
          .all(projectId) as SessionRow[])
      : (this.db.prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all() as SessionRow[]);
    return rows.map(mapSession);
  }

  searchSessions(query: string): SessionRecord[] {
    const trimmed = query.trim();
    if (!trimmed) {
      return this.listSessions();
    }
    const like = `%${trimmed}%`;
    const rows = this.db
      .prepare(
        `SELECT DISTINCT s.* FROM sessions s
         LEFT JOIN messages m ON m.session_id = s.id
         WHERE s.title LIKE ? OR m.content_json LIKE ?
         ORDER BY s.updated_at DESC
         LIMIT 50`,
      )
      .all(like, like) as SessionRow[];
    return rows.map(mapSession);
  }

  getSession(id: string): SessionRecord | null {
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as
      | SessionRow
      | undefined;
    return row ? mapSession(row) : null;
  }

  createSession(input: {
    projectId: string | null;
    mode: SessionMode;
    title: string;
    assistantMode?: boolean;
  }): SessionRecord {
    const id = randomUUID();
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO sessions (id, project_id, mode, title, koder_context_id, assistant_mode, crashed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.mode,
        input.title,
        null,
        input.assistantMode ? 1 : 0,
        now,
        now,
      );
    return this.getSession(id)!;
  }

  updateSessionMeta(
    id: string,
    patch: { title?: string; koderContextId?: string | null; crashed?: boolean },
  ): SessionRecord {
    const current = this.getSession(id);
    if (!current) {
      throw new Error(`Session not found: ${id}`);
    }
    this.db
      .prepare(
        `UPDATE sessions SET
          title = ?,
          koder_context_id = ?,
          crashed = ?,
          updated_at = ?
        WHERE id = ?`,
      )
      .run(
        patch.title ?? current.title,
        patch.koderContextId !== undefined ? patch.koderContextId : current.koderContextId,
        patch.crashed !== undefined ? (patch.crashed ? 1 : 0) : current.crashed ? 1 : 0,
        Date.now(),
        id,
      );
    return this.getSession(id)!;
  }

  deleteSession(id: string): void {
    this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  }

  // --- Messages ---
  listMessages(sessionId: string): MessageRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC')
      .all(sessionId) as MessageRow[];
    return rows.map(mapMessage);
  }

  addMessage(input: {
    sessionId: string;
    role: 'user' | 'assistant' | 'system';
    content: MessageContentPayload;
    toolEvents?: ToolEventRecord[];
  }): MessageRecord {
    const id = randomUUID();
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO messages (id, session_id, role, content_json, tool_events_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.sessionId,
        input.role,
        JSON.stringify(input.content),
        JSON.stringify(input.toolEvents ?? []),
        now,
      );
    this.db.prepare('UPDATE sessions SET updated_at = ? WHERE id = ?').run(now, input.sessionId);
    const row = this.db.prepare('SELECT * FROM messages WHERE id = ?').get(id) as MessageRow;
    return mapMessage(row);
  }

  // --- Local Schedules ---
  listLocalSchedules(): LocalScheduleRecord[] {
    const rows = this.db.prepare('SELECT * FROM local_schedules ORDER BY name ASC').all() as LocalScheduleRow[];
    return rows.map(mapSchedule);
  }

  getLocalSchedule(id: string): LocalScheduleRecord | null {
    const row = this.db.prepare('SELECT * FROM local_schedules WHERE id = ?').get(id) as
      | LocalScheduleRow
      | undefined;
    return row ? mapSchedule(row) : null;
  }

  createLocalSchedule(
    input: CreateLocalScheduleInput & { nextRunAt?: number | null },
  ): LocalScheduleRecord {
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO local_schedules
        (id, name, project_id, prompt, cron_expr, timezone, permission_policy, missed_policy, timeout_sec, enabled, next_run_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.name,
        input.projectId,
        input.prompt,
        input.cronExpr,
        input.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
        input.permissionPolicy ?? 'ask',
        input.missedPolicy ?? 'skip',
        input.timeoutSec ?? 300,
        input.enabled === false ? 0 : 1,
        input.nextRunAt ?? null,
      );
    return this.getLocalSchedule(id)!;
  }

  updateLocalSchedule(
    input: UpdateLocalScheduleInput & { nextRunAt?: number | null },
  ): LocalScheduleRecord {
    const current = this.getLocalSchedule(input.id);
    if (!current) {
      throw new Error(`Local schedule not found: ${input.id}`);
    }
    this.db
      .prepare(
        `UPDATE local_schedules SET
          name = ?,
          project_id = ?,
          prompt = ?,
          cron_expr = ?,
          timezone = ?,
          permission_policy = ?,
          missed_policy = ?,
          timeout_sec = ?,
          enabled = ?,
          next_run_at = ?
        WHERE id = ?`,
      )
      .run(
        input.name ?? current.name,
        input.projectId ?? current.projectId,
        input.prompt ?? current.prompt,
        input.cronExpr ?? current.cronExpr,
        input.timezone ?? current.timezone,
        input.permissionPolicy ?? current.permissionPolicy,
        input.missedPolicy ?? current.missedPolicy,
        input.timeoutSec ?? current.timeoutSec,
        input.enabled !== undefined ? (input.enabled ? 1 : 0) : current.enabled ? 1 : 0,
        input.nextRunAt !== undefined ? input.nextRunAt : current.nextRunAt,
        input.id,
      );
    return this.getLocalSchedule(input.id)!;
  }

  deleteLocalSchedule(id: string): void {
    this.db.prepare('DELETE FROM local_schedules WHERE id = ?').run(id);
  }

  createScheduleRun(input: {
    scheduleId: string;
    status: ScheduleRunStatus;
    startedAt?: number;
    logPath?: string | null;
  }): ScheduleRunRecord {
    const id = randomUUID();
    const startedAt = input.startedAt ?? Date.now();
    this.db
      .prepare(
        `INSERT INTO schedule_runs (id, schedule_id, status, started_at, finished_at, summary, log_path, error_text)
         VALUES (?, ?, ?, ?, NULL, NULL, ?, NULL)`,
      )
      .run(id, input.scheduleId, input.status, startedAt, input.logPath ?? null);
    const row = this.db.prepare('SELECT * FROM schedule_runs WHERE id = ?').get(id) as ScheduleRunRow;
    return mapScheduleRun(row);
  }

  finishScheduleRun(
    id: string,
    patch: {
      status: ScheduleRunStatus;
      summary?: string | null;
      errorText?: string | null;
      logPath?: string | null;
    },
  ): ScheduleRunRecord {
    const existing = this.db.prepare('SELECT * FROM schedule_runs WHERE id = ?').get(id) as
      | ScheduleRunRow
      | undefined;
    if (!existing) {
      throw new Error(`Schedule run not found: ${id}`);
    }
    this.db
      .prepare(
        `UPDATE schedule_runs SET
          status = ?,
          finished_at = ?,
          summary = ?,
          log_path = ?,
          error_text = ?
        WHERE id = ?`,
      )
      .run(
        patch.status,
        Date.now(),
        patch.summary ?? existing.summary,
        patch.logPath ?? existing.log_path,
        patch.errorText ?? existing.error_text,
        id,
      );
    const row = this.db.prepare('SELECT * FROM schedule_runs WHERE id = ?').get(id) as ScheduleRunRow;
    return mapScheduleRun(row);
  }

  listScheduleRuns(scheduleId?: string): ScheduleRunRecord[] {
    const rows = scheduleId
      ? (this.db
          .prepare('SELECT * FROM schedule_runs WHERE schedule_id = ? ORDER BY started_at DESC LIMIT 100')
          .all(scheduleId) as ScheduleRunRow[])
      : (this.db
          .prepare('SELECT * FROM schedule_runs ORDER BY started_at DESC LIMIT 100')
          .all() as ScheduleRunRow[]);
    return rows.map(mapScheduleRun);
  }

  // --- Local Connectors (no secret values stored) ---
  listConnectors(): LocalConnectorRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM local_connectors ORDER BY created_at DESC')
      .all() as ConnectorRow[];
    return rows.map(mapConnector);
  }

  saveConnector(
    input: Omit<LocalConnectorRecord, 'id' | 'createdAt'> & { id?: string },
  ): LocalConnectorRecord {
    const id = input.id && input.id.trim() ? input.id : randomUUID();
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO local_connectors (id, name, transport, target, args_json, env_keys_json, enabled, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           transport = excluded.transport,
           target = excluded.target,
           args_json = excluded.args_json,
           env_keys_json = excluded.env_keys_json,
           enabled = excluded.enabled`,
      )
      .run(
        id,
        input.name,
        input.transport,
        input.target,
        JSON.stringify(input.args ?? []),
        JSON.stringify(input.envKeys ?? []),
        input.enabled ? 1 : 0,
        now,
      );
    const row = this.db.prepare('SELECT * FROM local_connectors WHERE id = ?').get(id) as ConnectorRow;
    return mapConnector(row);
  }

  deleteConnector(id: string): void {
    this.db.prepare('DELETE FROM local_connectors WHERE id = ?').run(id);
  }

  // --- App Settings ---
  getAppSettings(): AppSettings {
    const defaults: AppSettings = {
      locale: 'en',
      theme: 'light',
      serverUrl: 'https://api.foldrun.io',
      defaultCloudProject: null,
      trayPaused: false,
      defaultResources: 'balanced',
      resourceProfiles: [],
    };
    const row = this.db
      .prepare("SELECT value_json FROM app_settings WHERE key = 'app_settings'")
      .get() as { value_json: string } | undefined;
    if (!row) return defaults;
    try {
      const saved = JSON.parse(row.value_json) as Partial<AppSettings> & { defaultCloudWorkspace?: string | null };
      // Settings saved before the rename kept the default cloud project under the old key.
      if (saved.defaultCloudProject === undefined && typeof saved.defaultCloudWorkspace === 'string') {
        saved.defaultCloudProject = saved.defaultCloudWorkspace;
      }
      return { ...defaults, ...saved };
    } catch {
      return defaults;
    }
  }

  saveAppSettings(patch: Partial<AppSettings>): AppSettings {
    const next = { ...this.getAppSettings(), ...patch };
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value_json) VALUES ('app_settings', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
      )
      .run(JSON.stringify(next));
    return next;
  }
}
