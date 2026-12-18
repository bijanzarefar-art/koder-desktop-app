import { ipcMain } from 'electron';
import { z } from 'zod';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { GalleryEntry, GalleryInstallResult } from '../../shared/types';
import { createEval, listEvals, readEval, writeEval } from '../files/eval-files';
import { createAgent, listAgents, readAgent, writeAgent } from '../files/agent-files';
import { readCoderSettings, setCoderSetting } from '../files/coder-model';
import { installGallerySkill, isSkillInstalled } from '../files/gallery-install';
import { projectFolder } from '../files/project-locator';
import { deleteProjectFile, listProjectFiles, readProjectFile, writeProjectFile } from '../files/project-files';
import { workspaceRootFor, type CloudIpcContext } from './ipc-helpers';

export function registerProjectIpcHandlers(ctx: CloudIpcContext): void {
  const { repos, apiClient, cliOps } = ctx;
  const workspaceRoot = workspaceRootFor(repos);

  // --- Evals ---
  const EvalRef = z.object({ workspaceId: z.string().min(1), path: z.string().min(1).max(300) });
  ipcMain.handle(IPC_CHANNELS.EVALS_LIST, (_ev, id: unknown) => listEvals(workspaceRoot(id)));
  ipcMain.handle(IPC_CHANNELS.EVALS_READ, (_ev, raw: unknown) => {
    const p = EvalRef.parse(raw);
    return readEval(workspaceRoot(p.workspaceId), p.path);
  });
  ipcMain.handle(IPC_CHANNELS.EVALS_WRITE, (_ev, raw: unknown) => {
    const p = EvalRef.extend({ content: z.string() }).parse(raw);
    writeEval(workspaceRoot(p.workspaceId), p.path, p.content);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.EVALS_CREATE, (_ev, raw: unknown) => {
    const p = z.object({ workspaceId: z.string().min(1), name: z.string().min(1).max(64), agent: z.string().min(1).max(64) }).parse(raw);
    return { path: createEval(workspaceRoot(p.workspaceId), p.name, p.agent) };
  });
  ipcMain.handle(IPC_CHANNELS.EVALS_RUN, (_ev, raw: unknown) => {
    const p = z.object({ workspaceId: z.string().min(1), name: z.string().min(1).max(64), lastOnly: z.boolean() }).parse(raw);
    return cliOps.runEval(workspaceRoot(p.workspaceId), p.name, p.lastOnly);
  });

  // --- The project's model and effort (agents/coder/agent.md) ---
  ipcMain.handle(IPC_CHANNELS.CODER_GET, (_ev, id: unknown) => readCoderSettings(workspaceRoot(id)));
  ipcMain.handle(IPC_CHANNELS.CODER_SET, (_ev, raw: unknown) => {
    const p = z
      .object({ workspaceId: z.string().min(1), key: z.enum(['model', 'effort']), value: z.string().max(80).nullable() })
      .parse(raw);
    return setCoderSetting(workspaceRoot(p.workspaceId), p.key, p.value);
  });

  // --- Agents (agent.md) ---
  const AgentRef = z.object({ workspaceId: z.string().min(1), path: z.string().min(1).max(300) });
  ipcMain.handle(IPC_CHANNELS.AGENTS_LIST, (_ev, id: unknown) => listAgents(workspaceRoot(id)));
  ipcMain.handle(IPC_CHANNELS.AGENTS_READ, (_ev, raw: unknown) => {
    const p = AgentRef.parse(raw);
    return readAgent(workspaceRoot(p.workspaceId), p.path);
  });
  ipcMain.handle(IPC_CHANNELS.AGENTS_WRITE, (_ev, raw: unknown) => {
    const p = AgentRef.extend({ content: z.string() }).parse(raw);
    writeAgent(workspaceRoot(p.workspaceId), p.path, p.content);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.AGENTS_CREATE, (_ev, raw: unknown) => {
    const p = z
      .object({ workspaceId: z.string().min(1), base: z.string().max(120), name: z.string().min(1).max(64) })
      .parse(raw);
    if (p.base !== '' && !/^workspaces\/[A-Za-z0-9._-]+$/.test(p.base)) throw new Error('Invalid location');
    return { path: createAgent(workspaceRoot(p.workspaceId), p.base, p.name) };
  });

  // --- Library gallery ---
  ipcMain.handle(IPC_CHANNELS.GALLERY_LIST, async (_ev, rawWs: unknown): Promise<GalleryEntry[]> => {
    const wsId = z.string().nullable().optional().parse(rawWs);
    const ws = wsId ? repos.getWorkspace(wsId) : null;
    const items = await apiClient.listGallery();
    return items.map((item) => ({
      name: item.name,
      kind: item.kind,
      title: item.title ?? item.name,
      description: item.description ?? '',
      accountCopy: item.installed ?? null,
      installedInProject:
        item.kind === 'skills' && ws && projectFolder(repos, ws.id) ? isSkillInstalled(ws.localPath, item.name) : false,
      installable: item.kind === 'skills' && (item.files?.length ?? 0) > 0,
    }));
  });
  ipcMain.handle(IPC_CHANNELS.GALLERY_INSTALL, async (_ev, raw: unknown): Promise<GalleryInstallResult> => {
    const p = z
      .object({ workspaceId: z.string().min(1), name: z.string().min(1).max(64), overwrite: z.boolean().optional() })
      .parse(raw);
    const folder = projectFolder(repos, p.workspaceId);
    if (!folder) return { ok: false, reason: 'no-project' };
    const item = (await apiClient.listGallery()).find((g) => g.name === p.name && g.kind === 'skills');
    if (!item) return { ok: false, reason: 'not-found' };
    const res = installGallerySkill(folder, item.name, item.files ?? [], p.overwrite ?? false);
    return res.ok ? { ok: true, written: res.written.length } : { ok: false, reason: res.reason };
  });
  ipcMain.handle(IPC_CHANNELS.GALLERY_UPGRADE, (_ev, raw: unknown) =>
    cliOps.galleryUpgrade(z.string().min(1).max(64).parse(raw)),
  );

  // --- Project files (knowledge, memory, state, storage, AGENTS.md) ---
  const FileRef = z.object({ workspaceId: z.string().min(1), path: z.string().min(1).max(500) });
  ipcMain.handle(IPC_CHANNELS.FILES_LIST, (_ev, id: unknown) => listProjectFiles(workspaceRoot(id)));
  ipcMain.handle(IPC_CHANNELS.FILES_READ, (_ev, raw: unknown) => {
    const p = FileRef.parse(raw);
    return readProjectFile(workspaceRoot(p.workspaceId), p.path);
  });
  ipcMain.handle(IPC_CHANNELS.FILES_WRITE, (_ev, raw: unknown) => {
    const p = FileRef.extend({ content: z.string() }).parse(raw);
    writeProjectFile(workspaceRoot(p.workspaceId), p.path, p.content);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.FILES_DELETE, (_ev, raw: unknown) => {
    const p = FileRef.parse(raw);
    deleteProjectFile(workspaceRoot(p.workspaceId), p.path);
    return { ok: true };
  });

}
