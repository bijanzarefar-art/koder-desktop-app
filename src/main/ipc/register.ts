import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { DEFAULT_RESOURCES, isResourceSpec, isValidProfileName } from '../../shared/resources';
import { z } from 'zod';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { UpdaterStatus } from '../../shared/types';
import type { KoderRepositories } from '../db/repositories';
import { listDirectory, previewFile } from '../files/browse';
import { FolderRegistry } from '../files/folder-registry';
import { parentFolder, resolveFolderTarget, resolveFolderToOpen } from '../files/folder-target';
import { HOME_PROJECT_ERROR, isHomeDirectory, koderVersion, normalizeProjectPath } from '../koder/paths';
import type { SessionManager } from '../koder/session-manager';
import { validateExternalUrl } from '../security/url-policy';

const LocaleSchema = z.enum(['fa', 'en']);
const ThemeSchema = z.enum(['light', 'dark']);

const ResourcePresetSchema = z.string().refine((v) => v === DEFAULT_RESOURCES || isResourceSpec(v), 'Not a valid resource limit');

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(120),
  localPath: z.string().min(1),
  cloudProject: z.string().nullable().optional(),
  defaultMode: z.enum(['local', 'cloud']).optional(),
  permissionPolicy: z.enum(['ask', 'auto_approve']).optional(),
  resourcePreset: ResourcePresetSchema.optional(),
  localOnly: z.boolean().optional(),
  allowOutsideSandbox: z.boolean().optional(),
  pinned: z.boolean().optional(),
});

const UpdateProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120).optional(),
  cloudProject: z.string().nullable().optional(),
  defaultMode: z.enum(['local', 'cloud']).optional(),
  permissionPolicy: z.enum(['ask', 'auto_approve']).optional(),
  resourcePreset: ResourcePresetSchema.optional(),
  localOnly: z.boolean().optional(),
  allowOutsideSandbox: z.boolean().optional(),
  pinned: z.boolean().optional(),
});

const CreateSessionSchema = z.object({
  projectId: z.string().nullable(),
  mode: z.enum(['chat', 'code']),
  title: z.string().min(1).max(200),
  assistantMode: z.boolean().optional(),
});

const SendMessageSchema = z.object({
  sessionId: z.string().min(1),
  text: z.string().min(1).max(100000),
  attachments: z.array(z.string()).optional(),
});

export interface MainIpcContext {
  repos: KoderRepositories;
  sessionManager: SessionManager;
  getWindow: () => BrowserWindow | null;
  runProjectCheck?: (projectPath: string) => Promise<{ ok: boolean; output: string }>;
  getUpdaterStatus?: () => UpdaterStatus;
  installUpdate?: () => Promise<{ installed: boolean; reason?: string }>;
  /** The folder chats without a project work in. */
  chatDir: string;
  /** Opens a folder in the system's file manager; returns an error text, or '' (as `shell.openPath` does). */
  openPath?: (dir: string) => Promise<string>;
  /** The system's folder picker starting in `from`; the chosen folder, or null when cancelled. */
  pickDirectory?: (from: string) => Promise<string | null>;
}

function defaultPickDirectory(ctx: MainIpcContext): (from: string) => Promise<string | null> {
  return async (from) => {
    const win = ctx.getWindow();
    const options = { properties: ['openDirectory' as const], defaultPath: from };
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return res.canceled ? null : (res.filePaths[0] ?? null);
  };
}

export function registerCoreIpcHandlers(ctx: MainIpcContext): void {
  const { repos, sessionManager } = ctx;

  // --- App ---
  ipcMain.handle(IPC_CHANNELS.APP_GET_SETTINGS, () => repos.getAppSettings());
  ipcMain.handle(IPC_CHANNELS.APP_SET_LOCALE, (_ev, rawLocale: unknown) => {
    const locale = LocaleSchema.parse(rawLocale);
    return repos.saveAppSettings({ locale });
  });
  ipcMain.handle(IPC_CHANNELS.APP_SET_THEME, (_ev, rawTheme: unknown) => {
    const theme = ThemeSchema.parse(rawTheme);
    return repos.saveAppSettings({ theme });
  });
  ipcMain.handle(IPC_CHANNELS.APP_SET_RESOURCES, (_ev, raw: unknown) => {
    const p = z
      .object({
        defaultResources: z.string().refine(isResourceSpec, 'Not a valid resource limit'),
        profiles: z
          .array(z.object({ name: z.string().refine(isValidProfileName), spec: z.string().refine(isResourceSpec) }))
          .max(30),
      })
      .parse(raw);
    const names = new Set<string>();
    for (const pr of p.profiles) {
      const key = pr.name.toLowerCase();
      if (names.has(key)) throw new Error(`Two profiles are named "${pr.name}"`);
      names.add(key);
    }
    return repos.saveAppSettings({ defaultResources: p.defaultResources, resourceProfiles: p.profiles });
  });
  ipcMain.handle(IPC_CHANNELS.APP_SET_DEFAULT_CLOUD_PROJECT, (_ev, rawWs: unknown) => {
    const defaultCloudProject = z.string().nullable().parse(rawWs);
    return repos.saveAppSettings({ defaultCloudProject });
  });
  ipcMain.handle(IPC_CHANNELS.APP_OPEN_EXTERNAL, async (_ev, rawUrl: unknown) => {
    const urlStr = z.string().min(1).parse(rawUrl);
    const validated = validateExternalUrl(urlStr);
    await shell.openExternal(validated.toString());
  });
  ipcMain.handle(IPC_CHANNELS.APP_GET_KODER_VERSION, () => koderVersion());
  ipcMain.handle(IPC_CHANNELS.APP_GET_UPDATER_STATUS, (): UpdaterStatus => {
    return ctx.getUpdaterStatus ? ctx.getUpdaterStatus() : { state: 'idle' };
  });
  ipcMain.handle(IPC_CHANNELS.APP_INSTALL_UPDATE, async () => {
    if (ctx.installUpdate) {
      return ctx.installUpdate();
    }
    return { installed: false, reason: 'Updater not configured in development' };
  });

  // --- Projects ---
  ipcMain.handle(IPC_CHANNELS.PROJECT_LIST, () => repos.listProjects());
  ipcMain.handle(IPC_CHANNELS.PROJECT_PICK_FOLDER, async () => {
    const win = ctx.getWindow();
    const res = await dialog.showOpenDialog(win ?? BrowserWindow.getFocusedWindow()!, {
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: app.getPath('home'),
    });
    if (res.canceled || res.filePaths.length === 0) {
      return null;
    }
    if (isHomeDirectory(res.filePaths[0])) {
      await dialog.showMessageBox(win ?? BrowserWindow.getFocusedWindow()!, {
        type: 'info',
        message: HOME_PROJECT_ERROR,
      });
      return null;
    }
    return res.filePaths[0];
  });
  ipcMain.handle(IPC_CHANNELS.PROJECT_CREATE, (_ev, rawInput: unknown) => {
    const parsed = CreateProjectSchema.parse(rawInput);
    const normalizedPath = normalizeProjectPath(parsed.localPath);
    if (isHomeDirectory(normalizedPath)) {
      throw new Error(HOME_PROJECT_ERROR);
    }
    return repos.createProject({
      ...parsed,
      localPath: normalizedPath,
      name: parsed.name || path.basename(normalizedPath),
    });
  });
  ipcMain.handle(IPC_CHANNELS.PROJECT_UPDATE, (_ev, rawInput: unknown) => {
    const parsed = UpdateProjectSchema.parse(rawInput);
    return repos.updateProject(parsed);
  });
  ipcMain.handle(IPC_CHANNELS.PROJECT_DELETE, (_ev, rawId: unknown) => {
    const id = z.string().min(1).parse(rawId);
    repos.deleteProject(id);
  });
  const picked = new FolderRegistry(randomUUID);
  const TargetSchema = z.object({ kind: z.enum(['project', 'session', 'folder']), id: z.string().min(1) });
  const rootOf = (raw: unknown): string => resolveFolderTarget(TargetSchema.parse(raw), repos, ctx.chatDir, picked);
  const RelPath = z.string().max(1000);
  ipcMain.handle(IPC_CHANNELS.FOLDER_LIST, (_ev, rawTarget: unknown, rawPath: unknown) => {
    const root = rootOf(rawTarget);
    return { ...listDirectory(root, RelPath.parse(rawPath ?? '')), root };
  });
  ipcMain.handle(IPC_CHANNELS.FOLDER_PREVIEW, (_ev, rawTarget: unknown, rawPath: unknown) =>
    previewFile(rootOf(rawTarget), RelPath.min(1).parse(rawPath)),
  );
  ipcMain.handle(IPC_CHANNELS.FOLDER_PICK, async (_ev, rawFrom: unknown) => {
    const from = rootOf(rawFrom);
    const chosen = await (ctx.pickDirectory ?? defaultPickDirectory(ctx))(from);
    if (!chosen) return null;
    return { target: { kind: 'folder' as const, id: picked.register(chosen) }, path: chosen };
  });
  ipcMain.handle(IPC_CHANNELS.FOLDER_PARENT, (_ev, rawFrom: unknown) => {
    const up = parentFolder(rootOf(rawFrom));
    return up ? { target: { kind: 'folder' as const, id: picked.register(up) }, path: up } : null;
  });
  ipcMain.handle(IPC_CHANNELS.FOLDER_OPEN, async (_ev, raw: unknown, rawPath?: unknown) => {
    const target = TargetSchema.parse(raw);
    // A file is shown by opening the folder it is in.
    const dir = resolveFolderToOpen(target, RelPath.parse(rawPath ?? ''), repos, ctx.chatDir, picked);
    const failed = await (ctx.openPath ?? shell.openPath)(dir);
    if (failed) throw new Error(failed);
    return { ok: true, path: dir };
  });
  ipcMain.handle(IPC_CHANNELS.PROJECT_RUN_CHECK, async (_ev, rawPath: unknown) => {
    const wsPath = normalizeProjectPath(z.string().min(1).parse(rawPath));
    if (ctx.runProjectCheck) {
      return ctx.runProjectCheck(wsPath);
    }
    return { ok: true, output: JSON.stringify({ ok: true, folder: wsPath, findings: [] }) };
  });

  // --- Sessions ---
  ipcMain.handle(IPC_CHANNELS.SESSION_LIST, (_ev, rawProjectId: unknown) => {
    const projectId = z.string().nullable().optional().parse(rawProjectId);
    return repos.listSessions(projectId ?? null);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_SEARCH, (_ev, rawQuery: unknown) => {
    const query = z.string().parse(rawQuery);
    return repos.searchSessions(query);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_CREATE, (_ev, rawInput: unknown) => {
    const parsed = CreateSessionSchema.parse(rawInput);
    return repos.createSession(parsed);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_RENAME, (_ev, raw: unknown) => {
    const p = z.object({ id: z.string().min(1), title: z.string().trim().min(1).max(120) }).parse(raw);
    return repos.updateSessionMeta(p.id, { title: p.title });
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_DELETE, async (_ev, rawId: unknown) => {
    const id = z.string().min(1).parse(rawId);
    await sessionManager.cancelTurn(id);
    repos.deleteSession(id);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_GET_MESSAGES, (_ev, rawId: unknown) => {
    const id = z.string().min(1).parse(rawId);
    return repos.listMessages(id);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_SEND_MESSAGE, async (_ev, rawParams: unknown) => {
    const parsed = SendMessageSchema.parse(rawParams);
    return sessionManager.sendMessage(parsed);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_CANCEL_TURN, async (_ev, rawId: unknown) => {
    const id = z.string().min(1).parse(rawId);
    await sessionManager.cancelTurn(id);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_RESUME, (_ev, rawId: unknown) => {
    const id = z.string().min(1).parse(rawId);
    return sessionManager.resumeSession(id);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_GET_PENDING_DIFF, (_ev, rawId: unknown) => {
    const id = z.string().min(1).parse(rawId);
    return sessionManager.getPendingDiff(id);
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_APPROVE_DIFF, (_ev, rawId: unknown) => {
    const id = z.string().min(1).parse(rawId);
    sessionManager.approveDiff(id);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.SESSION_REJECT_DIFF, (_ev, rawId: unknown) => {
    const id = z.string().min(1).parse(rawId);
    sessionManager.rejectDiff(id);
    return { ok: true };
  });
}
