import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import { IPC_CHANNELS, type KoderDesktopApi } from '../shared/ipc';

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, payload: T) => {
    listener(payload);
  };
  ipcRenderer.on(channel, wrapped);
  return () => {
    ipcRenderer.removeListener(channel, wrapped);
  };
}

function subscribeVoid(channel: string, listener: () => void): () => void {
  const wrapped = () => {
    listener();
  };
  ipcRenderer.on(channel, wrapped);
  return () => {
    ipcRenderer.removeListener(channel, wrapped);
  };
}

const koderApi: KoderDesktopApi = {
  app: {
    getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_SETTINGS),
    setLocale: (locale) => ipcRenderer.invoke(IPC_CHANNELS.APP_SET_LOCALE, locale),
    setTheme: (theme) => ipcRenderer.invoke(IPC_CHANNELS.APP_SET_THEME, theme),
    setResources: (input) => ipcRenderer.invoke(IPC_CHANNELS.APP_SET_RESOURCES, input),
    setDefaultCloudProject: (projectName) =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_SET_DEFAULT_CLOUD_PROJECT, projectName),
    openExternal: (url) => ipcRenderer.invoke(IPC_CHANNELS.APP_OPEN_EXTERNAL, url),
    getKoderVersion: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_KODER_VERSION),
    getUpdaterStatus: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_UPDATER_STATUS),
    installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.APP_INSTALL_UPDATE),
  },
  projects: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_LIST),
    pickFolder: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_PICK_FOLDER),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_CREATE, input),
    update: (input) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_UPDATE, input),
    delete: (id) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_DELETE, id),
    runCheck: (projectPath) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_RUN_CHECK, projectPath),
  },
  folders: {
    open: (target, path) => ipcRenderer.invoke(IPC_CHANNELS.FOLDER_OPEN, target, path),
    list: (target, path) => ipcRenderer.invoke(IPC_CHANNELS.FOLDER_LIST, target, path),
    pick: (from) => ipcRenderer.invoke(IPC_CHANNELS.FOLDER_PICK, from),
    parent: (from) => ipcRenderer.invoke(IPC_CHANNELS.FOLDER_PARENT, from),
    preview: (target, path) => ipcRenderer.invoke(IPC_CHANNELS.FOLDER_PREVIEW, target, path),
  },
  sessions: {
    list: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_LIST, projectId ?? null),
    search: (query) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_SEARCH, query),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_CREATE, input),
    delete: (sessionId) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_DELETE, sessionId),
    rename: (input) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_RENAME, input),
    getMessages: (sessionId) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_GET_MESSAGES, sessionId),
    sendMessage: (params) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_SEND_MESSAGE, params),
    cancelTurn: (sessionId) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_CANCEL_TURN, sessionId),
    resume: (sessionId) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_RESUME, sessionId),
    getPendingDiff: (sessionId) =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_GET_PENDING_DIFF, sessionId),
    approveDiff: (sessionId) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_APPROVE_DIFF, sessionId),
    rejectDiff: (sessionId) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_REJECT_DIFF, sessionId),
  },
  auth: {
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_GET_STATUS),
    setApiKey: (input) => ipcRenderer.invoke(IPC_CHANNELS.AUTH_SET_API_KEY, input),
    startDeviceLogin: (serverUrl) => ipcRenderer.invoke(IPC_CHANNELS.AUTH_START_DEVICE_LOGIN, serverUrl),
    pollDeviceLogin: (input) => ipcRenderer.invoke(IPC_CHANNELS.AUTH_POLL_DEVICE_LOGIN, input),
    signOut: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_SIGN_OUT),
    listCloudProjects: () => ipcRenderer.invoke(IPC_CHANNELS.CLOUD_LIST_PROJECTS),
    createCloudProject: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_CREATE_PROJECT, input),
    addCoderAgent: (projectName) =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_ADD_CODER_AGENT, projectName),
  },
  connectors: {
    listLocal: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECTOR_LIST_LOCAL),
    saveLocal: (input) => ipcRenderer.invoke(IPC_CHANNELS.CONNECTOR_SAVE_LOCAL, input),
    deleteLocal: (id) => ipcRenderer.invoke(IPC_CHANNELS.CONNECTOR_DELETE_LOCAL, id),
    connectOauthMcp: (input) => ipcRenderer.invoke(IPC_CHANNELS.CONNECTOR_OAUTH_MCP, input),
    listCloud: (projectName) => ipcRenderer.invoke(IPC_CHANNELS.CONNECTOR_LIST_CLOUD, projectName),
  },
  status: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.STATUS_GET),
    setBudget: (usd) => ipcRenderer.invoke(IPC_CHANNELS.STATUS_SET_BUDGET, usd),
  },
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  team: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.TEAM_GET),
    invite: (input) => ipcRenderer.invoke(IPC_CHANNELS.TEAM_INVITE, input),
    revokeInvite: (id) => ipcRenderer.invoke(IPC_CHANNELS.TEAM_REVOKE_INVITE, id),
    setRole: (input) => ipcRenderer.invoke(IPC_CHANNELS.TEAM_SET_ROLE, input),
    remove: (id) => ipcRenderer.invoke(IPC_CHANNELS.TEAM_REMOVE, id),
  },
  vault: {
    list: (projectName) => ipcRenderer.invoke(IPC_CHANNELS.VAULT_LIST, projectName),
    set: (input) => ipcRenderer.invoke(IPC_CHANNELS.VAULT_SET, input),
    delete: (input) => ipcRenderer.invoke(IPC_CHANNELS.VAULT_DELETE, input),
  },
  deploy: {
    run: (input) => ipcRenderer.invoke(IPC_CHANNELS.DEPLOY_RUN, input),
  },
  evals: {
    list: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.EVALS_LIST, projectId),
    read: (input) => ipcRenderer.invoke(IPC_CHANNELS.EVALS_READ, input),
    write: (input) => ipcRenderer.invoke(IPC_CHANNELS.EVALS_WRITE, input),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.EVALS_CREATE, input),
    run: (input) => ipcRenderer.invoke(IPC_CHANNELS.EVALS_RUN, input),
  },
  agents: {
    list: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.AGENTS_LIST, projectId),
    read: (input) => ipcRenderer.invoke(IPC_CHANNELS.AGENTS_READ, input),
    write: (input) => ipcRenderer.invoke(IPC_CHANNELS.AGENTS_WRITE, input),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.AGENTS_CREATE, input),
  },
  coder: {
    get: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.CODER_GET, projectId),
    set: (input) => ipcRenderer.invoke(IPC_CHANNELS.CODER_SET, input),
  },
  terminal: {
    open: (input) => ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_OPEN, input),
    write: (input) => ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_WRITE, input),
    resize: (input) => ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_RESIZE, input),
    close: (id) => ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_CLOSE, id),
  },
  gallery: {
    list: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.GALLERY_LIST, projectId),
    install: (input) => ipcRenderer.invoke(IPC_CHANNELS.GALLERY_INSTALL, input),
    upgrade: (name) => ipcRenderer.invoke(IPC_CHANNELS.GALLERY_UPGRADE, name),
  },
  files: {
    list: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.FILES_LIST, projectId),
    read: (input) => ipcRenderer.invoke(IPC_CHANNELS.FILES_READ, input),
    write: (input) => ipcRenderer.invoke(IPC_CHANNELS.FILES_WRITE, input),
    remove: (input) => ipcRenderer.invoke(IPC_CHANNELS.FILES_DELETE, input),
  },
  models: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.MODEL_GET),
    set: (input) => ipcRenderer.invoke(IPC_CHANNELS.MODEL_SET, input),
    prices: () => ipcRenderer.invoke(IPC_CHANNELS.MODEL_PRICES),
    list: () => ipcRenderer.invoke(IPC_CHANNELS.MODEL_LIST),
  },
  skills: {
    list: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.SKILL_LIST, projectId),
    saveLocal: (input) => ipcRenderer.invoke(IPC_CHANNELS.SKILL_SAVE_LOCAL, input),
    pickArchive: () => ipcRenderer.invoke(IPC_CHANNELS.SKILL_PICK_ARCHIVE),
    importDryRun: (input) => ipcRenderer.invoke(IPC_CHANNELS.SKILL_IMPORT_DRY_RUN, input),
    importApply: (input) => ipcRenderer.invoke(IPC_CHANNELS.SKILL_IMPORT_APPLY, input),
  },
  flows: {
    list: (projectName) => ipcRenderer.invoke(IPC_CHANNELS.FLOW_LIST, projectName),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.FLOW_CREATE, input),
    update: (input) => ipcRenderer.invoke(IPC_CHANNELS.FLOW_UPDATE, input),
    run: (input) => ipcRenderer.invoke(IPC_CHANNELS.FLOW_RUN, input),
    listRuns: (projectName) => ipcRenderer.invoke(IPC_CHANNELS.RUN_LIST, projectName),
    getRun: (input) => ipcRenderer.invoke(IPC_CHANNELS.RUN_GET, input),
    stopRun: (input) => ipcRenderer.invoke(IPC_CHANNELS.RUN_STOP, input),
    listInbox: (projectName) => ipcRenderer.invoke(IPC_CHANNELS.INBOX_LIST, projectName),
    decideInbox: (input) => ipcRenderer.invoke(IPC_CHANNELS.INBOX_DECIDE, input),
  },
  schedules: {
    listLocal: () => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_LIST_LOCAL),
    createLocal: (input) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_CREATE_LOCAL, input),
    updateLocal: (input) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_UPDATE_LOCAL, input),
    deleteLocal: (id) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_DELETE_LOCAL, id),
    runNow: (id) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_RUN_NOW, id),
    listRuns: (scheduleId) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_LIST_RUNS, scheduleId),
    readLog: (logPath) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_READ_LOG, logPath),
    previewCron: (input) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_PREVIEW_CRON, input),
    listCloud: () => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_LIST_CLOUD),
    triggerCloud: () => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULE_TRIGGER_CLOUD),
  },
  events: {
    onStatus: (listener) => subscribe(IPC_CHANNELS.EVENT_STATUS, listener),
    onOpenSession: (listener) => subscribe(IPC_CHANNELS.EVENT_OPEN_SESSION, listener),
    onStream: (listener) => subscribe(IPC_CHANNELS.EVENT_STREAM, listener),
    onDiffReady: (listener) => subscribe(IPC_CHANNELS.EVENT_DIFF_READY, listener),
    onTerminalData: (listener) => subscribe(IPC_CHANNELS.EVENT_TERMINAL_DATA, listener),
    onTerminalExit: (listener) => subscribe(IPC_CHANNELS.EVENT_TERMINAL_EXIT, listener),
    onAuthRequired: (listener) => subscribeVoid(IPC_CHANNELS.EVENT_AUTH_REQUIRED, listener),
    onScheduleUpdated: (listener) => subscribeVoid(IPC_CHANNELS.EVENT_SCHEDULE_UPDATED, listener),
    onUpdaterStatus: (listener) => subscribe(IPC_CHANNELS.EVENT_UPDATER_STATUS, listener),
  },
};

contextBridge.exposeInMainWorld('koderApi', koderApi);
