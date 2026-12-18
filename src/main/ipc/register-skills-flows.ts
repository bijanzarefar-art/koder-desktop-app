import { BrowserWindow, dialog, ipcMain } from 'electron';
import { z } from 'zod';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { SkillSummary } from '../../shared/types';
import { SECRET_KEYS } from '../security/secret-store';
import type { CloudIpcContext } from './ipc-helpers';

export function registerSkillsFlowsIpcHandlers(ctx: CloudIpcContext): void {
  const { repos, secretStore, apiClient, cliOps } = ctx;

  // --- Skills ---
  ipcMain.handle(IPC_CHANNELS.SKILL_LIST, async (_ev, rawWsId: unknown): Promise<SkillSummary[]> => {
    const wsId = z.string().nullable().optional().parse(rawWsId);
    const localSkills: SkillSummary[] = [];
    const ws = wsId ? repos.getWorkspace(wsId) : null;
    localSkills.push(...cliOps.listLocalWorkspaceSkills(ws?.localPath ?? null));
    const cloudSkills: SkillSummary[] = [];
    if (secretStore.getSecret(SECRET_KEYS.FOLDRUN_TOKEN)) {
      try {
        const gallery = await apiClient.listGallery();
        for (const item of gallery) {
          if (item.kind !== 'skills') continue;
          const skillMd = item.files?.find((f) => f.file.endsWith('SKILL.md'))?.content ?? '';
          cloudSkills.push({
            name: item.name,
            scope: 'cloud',
            path: `cloud://gallery/${item.name}`,
            description: item.description ?? item.title ?? '',
            content: skillMd,
          });
        }
      } catch {
        // Offline or unauthorized: local skills remain accessible
      }
    }
    return [...localSkills, ...cloudSkills];
  });

  ipcMain.handle(IPC_CHANNELS.SKILL_SAVE_LOCAL, (_ev, raw: unknown) => {
    const parsed = z
      .object({ workspaceId: z.string().min(1), name: z.string().min(1), content: z.string() })
      .parse(raw);
    const ws = repos.getWorkspace(parsed.workspaceId);
    if (!ws) throw new Error('Workspace not found');
    return cliOps.saveLocalWorkspaceSkill(ws.localPath, parsed.name, parsed.content);
  });

  ipcMain.handle(IPC_CHANNELS.SKILL_PICK_ARCHIVE, async () => {
    const win = ctx.getWindow() ?? BrowserWindow.getFocusedWindow();
    if (!win) return null;
    const res = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Skill Archives', extensions: ['skill', 'zip'] }],
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle(IPC_CHANNELS.SKILL_IMPORT_DRY_RUN, (_ev, raw: unknown) => {
    const parsed = z.object({ workspaceId: z.string().nullable(), source: z.string().min(1) }).parse(raw);
    const ws = parsed.workspaceId ? repos.getWorkspace(parsed.workspaceId) : null;
    return cliOps.importSkillDryRun(ws?.localPath ?? null, parsed.source);
  });

  ipcMain.handle(IPC_CHANNELS.SKILL_IMPORT_APPLY, (_ev, raw: unknown) => {
    const parsed = z
      .object({ workspaceId: z.string().nullable(), source: z.string().min(1), overwrite: z.boolean().optional() })
      .parse(raw);
    const ws = parsed.workspaceId ? repos.getWorkspace(parsed.workspaceId) : null;
    return cliOps.importSkillApply(ws?.localPath ?? null, parsed.source, parsed.overwrite ?? false);
  });

  // --- Flows, Runs & Inbox ---
  ipcMain.handle(IPC_CHANNELS.FLOW_LIST, (_ev, rawWs: unknown) => {
    return apiClient.listFlows(z.string().min(1).parse(rawWs));
  });
  ipcMain.handle(IPC_CHANNELS.FLOW_CREATE, (_ev, raw: unknown) => {
    const parsed = z
      .object({
        workspaceName: z.string().min(1),
        name: z.string().min(1),
        pattern: z.enum(['pipeline', 'review-loop', 'fan-out', 'debate', 'router']),
      })
      .parse(raw);
    return apiClient.createFlow(parsed.workspaceName, { name: parsed.name, pattern: parsed.pattern });
  });
  ipcMain.handle(IPC_CHANNELS.FLOW_UPDATE, (_ev, raw: unknown) => {
    const parsed = z
      .object({
        workspaceName: z.string().min(1),
        flowName: z.string().min(1),
        edit: z.record(z.unknown()),
      })
      .parse(raw);
    return apiClient.patchFlow(parsed.workspaceName, parsed.flowName, parsed.edit);
  });
  ipcMain.handle(IPC_CHANNELS.FLOW_RUN, (_ev, raw: unknown) => {
    const parsed = z
      .object({
        workspaceName: z.string().min(1),
        flowName: z.string().min(1),
        task: z.string().optional(),
        test: z.boolean().optional(),
      })
      .parse(raw);
    return apiClient.runFlow(parsed.workspaceName, parsed.flowName, {
      task: parsed.task,
      test: parsed.test,
    });
  });
  ipcMain.handle(IPC_CHANNELS.RUN_LIST, (_ev, rawWs: unknown) => {
    return apiClient.listRuns(z.string().min(1).parse(rawWs));
  });
  ipcMain.handle(IPC_CHANNELS.RUN_GET, (_ev, raw: unknown) => {
    const parsed = z.object({ workspaceName: z.string().min(1), runId: z.string().min(1) }).parse(raw);
    return apiClient.getRun(parsed.workspaceName, parsed.runId);
  });
  ipcMain.handle(IPC_CHANNELS.RUN_STOP, async (_ev, raw: unknown) => {
    const parsed = z.object({ workspaceName: z.string().min(1), runId: z.string().min(1) }).parse(raw);
    await apiClient.stopRun(parsed.workspaceName, parsed.runId);
  });
  ipcMain.handle(IPC_CHANNELS.INBOX_LIST, (_ev, rawWs: unknown) => {
    const ws = z.string().optional().parse(rawWs);
    return apiClient.listInbox(ws);
  });
  ipcMain.handle(IPC_CHANNELS.INBOX_DECIDE, async (_ev, raw: unknown) => {
    const parsed = z
      .object({
        workspaceName: z.string().min(1),
        runId: z.string().optional(),
        inboxId: z.string().min(1),
        action: z.enum(['approve', 'deny', 'answer', 'dismiss']),
        answerText: z.string().optional(),
      })
      .parse(raw);
    if ((parsed.action === 'approve' || parsed.action === 'deny') && parsed.runId) {
      return apiClient.approveRun(parsed.workspaceName, parsed.runId, parsed.action);
    }
    if (parsed.action === 'answer' && parsed.runId && parsed.answerText) {
      return apiClient.answerRun(parsed.workspaceName, parsed.runId, parsed.answerText);
    }
    return apiClient.decideInbox(parsed.inboxId, 'dismiss');
  });
}
