import fs from 'node:fs';
import path from 'node:path';
import { ipcMain } from 'electron';
import { z } from 'zod';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { FoldrunOpenApiClient } from '../cloud/openapi-client';
import type { KoderRepositories } from '../db/repositories';
import { type LocalScheduler, previewCron } from '../scheduler/local-scheduler';

const CreateScheduleSchema = z.object({
  name: z.string().min(1).max(120),
  workspaceId: z.string().min(1),
  prompt: z.string().min(1).max(20000),
  cronExpr: z.string().min(1).max(120),
  timezone: z.string().optional(),
  permissionPolicy: z.enum(['ask', 'auto_approve']).optional(),
  missedPolicy: z.enum(['skip', 'run_once']).optional(),
  timeoutSec: z.number().int().min(5).max(86400).optional(),
  enabled: z.boolean().optional(),
});

const UpdateScheduleSchema = CreateScheduleSchema.partial().extend({
  id: z.string().min(1),
});

export function registerScheduleIpcHandlers(
  repos: KoderRepositories,
  scheduler: LocalScheduler,
  apiClient: FoldrunOpenApiClient,
  logsDir: string,
): void {
  ipcMain.handle(IPC_CHANNELS.SCHEDULE_LIST_LOCAL, () => repos.listLocalSchedules());

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_CREATE_LOCAL, (_ev, raw: unknown) => {
    const parsed = CreateScheduleSchema.parse(raw);
    return scheduler.createSchedule(parsed);
  });

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_UPDATE_LOCAL, (_ev, raw: unknown) => {
    const parsed = UpdateScheduleSchema.parse(raw);
    return scheduler.updateSchedule(parsed);
  });

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_DELETE_LOCAL, (_ev, rawId: unknown) => {
    scheduler.deleteSchedule(z.string().min(1).parse(rawId));
  });

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_RUN_NOW, (_ev, rawId: unknown) => {
    return scheduler.executeSchedule(z.string().min(1).parse(rawId), true);
  });

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_LIST_RUNS, (_ev, rawId: unknown) => {
    const scheduleId = z.string().optional().parse(rawId);
    return repos.listScheduleRuns(scheduleId);
  });

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_READ_LOG, (_ev, rawPath: unknown) => {
    const requested = path.resolve(z.string().min(1).parse(rawPath));
    const safeRoot = path.resolve(logsDir);
    if (!requested.startsWith(safeRoot + path.sep)) {
      throw new Error('Disallowed schedule log path');
    }
    if (!fs.existsSync(requested)) return '';
    return fs.readFileSync(requested, 'utf8');
  });

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_PREVIEW_CRON, (_ev, raw: unknown) => {
    const parsed = z
      .object({
        cronExpr: z.string(),
        timezone: z.string().optional(),
        count: z.number().int().min(1).max(10).optional(),
      })
      .parse(raw);
    return previewCron(parsed.cronExpr, parsed.timezone, parsed.count ?? 3);
  });

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_LIST_CLOUD, () => apiClient.listSchedules());
  ipcMain.handle(IPC_CHANNELS.SCHEDULE_TRIGGER_CLOUD, () => apiClient.triggerSchedules());
}
