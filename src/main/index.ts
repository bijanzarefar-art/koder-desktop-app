import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, ipcMain, Notification, powerMonitor, safeStorage, session, shell } from 'electron';
import { IPC_CHANNELS } from '../shared/ipc';
import { FoldrunOpenApiClient } from './cloud/openapi-client';
import type { CloudProjects } from './koder/cloud-target';
import { openDatabase } from './db/database';
import { KoderRepositories } from './db/repositories';
import { registerCoreIpcHandlers } from './ipc/register';
import { registerCloudIpcHandlers } from './ipc/register-cloud';
import { registerTerminalIpcHandlers } from './ipc/register-terminal';
import { registerScheduleIpcHandlers } from './ipc/register-schedules';
import { KoderCliOps } from './koder/cli-ops';
import { ProcessTreeManager } from './koder/process-tree';
import { SessionManager } from './koder/session-manager';
import { StatusTracker } from './status/status-tracker';
import { LocalScheduler, logRunError } from './scheduler/local-scheduler';
import { SECRET_KEYS, type SafeCryptoAdapter, SecretStore } from './security/secret-store';
import { buildCspHeader, isAppPage, validateExternalUrl } from './security/url-policy';
import { spawnWithNodePty } from './terminal/node-pty-factory';
import { TerminalManager } from './terminal/terminal-manager';
import { SystemTrayManager } from './tray/system-tray';
import { AppAutoUpdater } from './updater/auto-updater';

let mainWindow: BrowserWindow | null = null;
let sessionManager: SessionManager | null = null;
let localScheduler: LocalScheduler | null = null;
let trayManager: SystemTrayManager | null = null;
let terminals: TerminalManager | null = null;
let statusTracker: StatusTracker | null = null;
let autoUpdater: AppAutoUpdater | null = null;
let isQuitting = false;
const processTree = new ProcessTreeManager();

/** How long a look at the account's projects is trusted before asking the platform again. */
const CLOUD_PROJECTS_TTL_MS = 30_000;

/**
 * The account's Foldrun projects for SessionManager: asked before a turn so koder is never sent
 * (`--to`) to a project that is not there, with `--yes` answering koder's own creation prompt.
 */
function createCloudProjects(client: FoldrunOpenApiClient): CloudProjects & { invalidate: () => void } {
  let namesCache: { at: number; names: string[] } | null = null;
  const coderCache = new Map<string, { at: number; hasCoder: boolean | null }>();
  return {
    async listNames() {
      if (namesCache && Date.now() - namesCache.at < CLOUD_PROJECTS_TTL_MS) return namesCache.names;
      try {
        const names = (await client.listProjects()).map((w) => w.name);
        namesCache = { at: Date.now(), names };
        return names;
      } catch {
        return null; // offline or no token: the bound name is passed through and koder says what it finds
      }
    },
    async hasCoderAgent(project: string) {
      const cached = coderCache.get(project);
      if (cached && Date.now() - cached.at < CLOUD_PROJECTS_TTL_MS) return cached.hasCoder;
      try {
        const agents = await client.listAgents(project);
        const hasCoder = agents.some((a) => a.name === 'coder');
        coderCache.set(project, { at: Date.now(), hasCoder });
        return hasCoder;
      } catch {
        return null;
      }
    },
    invalidate() {
      namesCache = null;
      coderCache.clear();
    },
  };
}

function createCryptoAdapter(): SafeCryptoAdapter {
  const isE2e = process.env['KODER_E2E'] === '1';
  return {
    isEncryptionAvailable: () => safeStorage.isEncryptionAvailable() || isE2e,
    encryptString: (plainText: string) => {
      if (safeStorage.isEncryptionAvailable()) {
        return safeStorage.encryptString(plainText);
      }
      return Buffer.from(plainText, 'utf8');
    },
    decryptString: (encrypted: Buffer) => {
      if (safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(encrypted);
      }
      return encrypted.toString('utf8');
    },
  };
}

function createMainWindow(): BrowserWindow {
  const isDev = Boolean(process.env['ELECTRON_RENDERER_URL']);
  const rendererFile = path.join(__dirname, '../renderer/index.html');
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Koder Desktop',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = validateExternalUrl(url);
      void shell.openExternal(parsed.toString());
    } catch {
      // Blocked non-https popup
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAppPage(url, process.env['ELECTRON_RENDERER_URL'] || pathToFileURL(rendererFile).href)) {
      event.preventDefault();
    }
  });

  win.on('close', (event) => {
    if (
      !isQuitting &&
      process.env['KODER_E2E'] !== '1' &&
      trayManager?.shouldKeepAliveInTray()
    ) {
      event.preventDefault();
      win.hide();
    }
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    void win.loadFile(rendererFile);
  }

  return win;
}

app.whenReady().then(() => {
  const isDev = Boolean(process.env['ELECTRON_RENDERER_URL']);
  // Packaged builds take their icon from build/icon.icns; a dev run needs it set by hand.
  if (isDev && process.platform === 'darwin') app.dock?.setIcon(path.join(app.getAppPath(), 'build/icon.png'));
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [buildCspHeader(isDev)],
      },
    });
  });

  const userDataDir = app.getPath('userData');
  // The name on disk since the first release: renaming it would lose the files of existing chats.
  const CHAT_DIR = 'chat-workspace';
  const db = openDatabase(path.join(userDataDir, 'koder.sqlite'));
  const repos = new KoderRepositories(db);
  const secretStore = new SecretStore(
    path.join(userDataDir, 'secrets.enc.json'),
    createCryptoAdapter(),
  );

  statusTracker = new StatusTracker(
    (snapshot) => {
      mainWindow?.webContents.send(IPC_CHANNELS.EVENT_STATUS, snapshot);
      trayManager?.setStatus(snapshot.running, snapshot.waiting);
      if (process.platform === 'darwin') app.dock?.setBadge(snapshot.waiting > 0 ? String(snapshot.waiting) : '');
      else app.setBadgeCount(snapshot.waiting);
    },
    (notice) => {
      if (process.env['KODER_E2E'] === '1' || !Notification.isSupported()) return;
      if (mainWindow?.isFocused()) return; // the person is looking at it already
      const title =
        notice.kind === 'approval'
          ? 'Koder: approval needed'
          : notice.kind === 'failed'
            ? 'Koder: a chat failed'
            : 'Koder: a chat finished';
      const body = notice.kind === 'approval' ? `${notice.text} file(s) wait for your review` : notice.text.slice(0, 140);
      const n = new Notification({ title, body });
      n.on('click', () => {
        if (!mainWindow || mainWindow.isDestroyed()) mainWindow = createMainWindow();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send(IPC_CHANNELS.EVENT_OPEN_SESSION, notice.sessionId);
      });
      n.show();
    },
  );

  const apiClient = new FoldrunOpenApiClient(
    () => repos.getAppSettings().serverUrl,
    secretStore,
    () => {
      mainWindow?.webContents.send(IPC_CHANNELS.EVENT_AUTH_REQUIRED);
    },
    fetch,
    app.getVersion(),
  );
  const cloudProjects = createCloudProjects(apiClient);

  sessionManager = new SessionManager(
    repos,
    secretStore,
    processTree,
    {
      onStreamEvent: (packet) => {
        mainWindow?.webContents.send(IPC_CHANNELS.EVENT_STREAM, packet);
        statusTracker?.onStream(packet);
      },
      onDiffReady: (bundle) => {
        mainWindow?.webContents.send(IPC_CHANNELS.EVENT_DIFF_READY, bundle);
        statusTracker?.onDiffReady(bundle);
      },
      onDiffResolved: (id) => statusTracker?.onDiffResolved(id),
      onAuthRequired: () => {
        mainWindow?.webContents.send(IPC_CHANNELS.EVENT_AUTH_REQUIRED);
      },
    },
    path.join(userDataDir, CHAT_DIR),
    cloudProjects,
  );

  const cliOps = new KoderCliOps(repos, secretStore, processTree);

  const scheduleLogsDir = path.join(userDataDir, 'schedule-logs');
  localScheduler = new LocalScheduler(repos, secretStore, processTree, scheduleLogsDir, {
    onScheduleUpdated: () => {
      mainWindow?.webContents.send(IPC_CHANNELS.EVENT_SCHEDULE_UPDATED);
      trayManager?.refreshMenu();
    },
    onNotify: (title, body) => {
      if (process.env['KODER_E2E'] !== '1' && Notification.isSupported()) {
        new Notification({ title, body }).show();
      }
    },
  });

  autoUpdater = new AppAutoUpdater(
    () => Boolean(sessionManager?.hasActiveRuns() || localScheduler?.hasActiveRuns()),
    (status) => {
      mainWindow?.webContents.send(IPC_CHANNELS.EVENT_UPDATER_STATUS, status);
    },
  );
  autoUpdater.init();

  terminals = new TerminalManager({
    repos,
    spawn: spawnWithNodePty,
    getToken: () => secretStore.getSecret(SECRET_KEYS.FOLDRUN_TOKEN),
    defaultDir: path.join(userDataDir, CHAT_DIR),
    track: (pid, alive) => (alive ? processTree.register(pid) : processTree.unregister(pid)),
    killTree: (pid) => processTree.killProcessTree(pid),
    onData: (id, data) => mainWindow?.webContents.send(IPC_CHANNELS.EVENT_TERMINAL_DATA, { id, data }),
    onExit: (id, code) => mainWindow?.webContents.send(IPC_CHANNELS.EVENT_TERMINAL_EXIT, { id, code }),
  });
  registerTerminalIpcHandlers(terminals);

  ipcMain.handle(IPC_CHANNELS.STATUS_GET, () => statusTracker!.snapshot());
  ipcMain.handle(IPC_CHANNELS.STATUS_SET_BUDGET, (_ev, raw: unknown) => {
    const usd = raw === null ? null : Number(raw);
    if (usd !== null && (!Number.isFinite(usd) || usd < 0)) throw new Error('Invalid budget');
    statusTracker!.setBudgetUsd(usd);
    return statusTracker!.snapshot();
  });

  registerCoreIpcHandlers({
    repos,
    sessionManager,
    getWindow: () => mainWindow,
    chatDir: path.join(userDataDir, CHAT_DIR),
    runProjectCheck: (wsPath) => cliOps.checkProject(wsPath),
    getUpdaterStatus: () => autoUpdater?.getStatus() ?? { state: 'idle' },
    installUpdate: () =>
      autoUpdater ? autoUpdater.installIfIdle() : Promise.resolve({ installed: false }),
  });
  registerCloudIpcHandlers({
    repos,
    secretStore,
    apiClient,
    cliOps,
    getWindow: () => mainWindow,
    cloudProjects,
  });
  registerScheduleIpcHandlers(repos, localScheduler, apiClient, scheduleLogsDir);

  mainWindow = createMainWindow();

  if (process.env['KODER_E2E'] !== '1') {
    trayManager = new SystemTrayManager(
      repos,
      localScheduler,
      () => {
        if (!mainWindow || mainWindow.isDestroyed()) {
          mainWindow = createMainWindow();
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
      },
      () => {
        isQuitting = true;
        app.quit();
      },
    );
    trayManager.init();
  }

  localScheduler.start();
  powerMonitor.on('resume', () => {
    localScheduler?.handleWakeOrStartup(Date.now()).catch(logRunError);
  });

  app.on('activate', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      mainWindow = createMainWindow();
    } else {
      mainWindow.show();
    }
  });
});

let cleaningUp = false;
app.on('before-quit', (event) => {
  isQuitting = true;
  if (cleaningUp) return;
  localScheduler?.stop();
  trayManager?.destroy();
  void terminals?.closeAll();
  if (processTree.hasActive() || sessionManager?.hasActiveRuns()) {
    event.preventDefault();
    cleaningUp = true;
    void Promise.resolve(sessionManager?.shutdown())
      .then(() => processTree.killAll())
      .finally(() => {
        app.quit();
      });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (
      process.env['KODER_E2E'] === '1' ||
      !trayManager?.shouldKeepAliveInTray()
    ) {
      app.quit();
    }
  }
});
