/**
 * Ports: what the application code (sessions, scheduler, tray, CLI operations) needs from storage.
 * They are small on purpose, one per need, and they only speak shared types. SQLite
 * (`main/db/repositories.ts`) implements them; the application never names SQLite.
 */
import type {
  AppSettings,
  CreateLocalScheduleInput,
  LocalScheduleRecord,
  MessageContentPayload,
  MessageRecord,
  ScheduleRunRecord,
  ScheduleRunStatus,
  SessionRecord,
  ToolEventRecord,
  UpdateLocalScheduleInput,
  WorkspaceRecord,
} from '../../shared/types';

export interface SettingsReader {
  getAppSettings(): AppSettings;
}

export interface SettingsStore extends SettingsReader {
  saveAppSettings(patch: Partial<AppSettings>): AppSettings;
}

export interface WorkspaceLookup {
  getWorkspace(id: string): WorkspaceRecord | null;
}

export interface SessionStore {
  getSession(id: string): SessionRecord | null;
  updateSessionMeta(
    id: string,
    patch: { title?: string; koderContextId?: string | null; crashed?: boolean },
  ): SessionRecord;
  addMessage(input: {
    sessionId: string;
    role: 'user' | 'assistant' | 'system';
    content: MessageContentPayload;
    toolEvents?: ToolEventRecord[];
  }): MessageRecord;
}

export interface ScheduleReader {
  listLocalSchedules(): LocalScheduleRecord[];
}

export interface ScheduleStore extends ScheduleReader {
  getLocalSchedule(id: string): LocalScheduleRecord | null;
  createLocalSchedule(input: CreateLocalScheduleInput & { nextRunAt?: number | null }): LocalScheduleRecord;
  updateLocalSchedule(input: UpdateLocalScheduleInput & { nextRunAt?: number | null }): LocalScheduleRecord;
  deleteLocalSchedule(id: string): void;
  createScheduleRun(input: {
    scheduleId: string;
    status: ScheduleRunStatus;
    startedAt?: number;
    logPath?: string | null;
  }): ScheduleRunRecord;
  finishScheduleRun(
    id: string,
    patch: {
      status: ScheduleRunStatus;
      summary?: string | null;
      errorText?: string | null;
      logPath?: string | null;
    },
  ): ScheduleRunRecord;
}
