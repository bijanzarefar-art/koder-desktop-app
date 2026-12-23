import type {
  AppLocale,
  AppSettings,
  ThemeMode,
  AuthStatus,
  CliLoginInit,
  CloudConnectionSummary,
  CloudModelInfo,
  CloudScheduleItem,
  CloudWorkspaceOption,
  CreateLocalScheduleInput,
  CreateWorkspaceInput,
  AgentFileSummary,
  ResourceProfile,
  CoderSettings,
  DeployAction,
  SecretEntry,
  TeamInviteInput,
  TeamInviteResult,
  TeamRole,
  TeamSnapshot,
  DeployResult,
  EvalFileSummary,
  EvalRunResult,
  FlowSummary,
  GalleryEntry,
  GalleryInstallResult,
  InboxItem,
  LocalConnectorRecord,
  ModelChoiceInput,
  ModelConfig,
  LocalScheduleRecord,
  MessageRecord,
  PendingDiffBundle,
  RendererStreamPacket,
  ProjectFileEntry,
  RunDetail,
  RunSummary,
  ScheduleRunRecord,
  SessionMode,
  StatusSnapshot,
  SessionRecord,
  SkillImportDryRunResult,
  SkillSummary,
  UpdateLocalScheduleInput,
  UpdateWorkspaceInput,
  UpdaterStatus,
  WorkspaceRecord,
  BrowseEntry,
  BrowsePreview,
  FolderTarget,
} from './types';

export const IPC_CHANNELS = {
  APP_GET_SETTINGS: 'app:get-settings',
  APP_SET_LOCALE: 'app:set-locale',
  APP_SET_THEME: 'app:set-theme',
  APP_SET_RESOURCES: 'app:set-resources',
  APP_SET_DEFAULT_CLOUD_WORKSPACE: 'app:set-default-cloud-workspace',
  APP_OPEN_EXTERNAL: 'app:open-external',
  APP_GET_UPDATER_STATUS: 'app:get-updater-status',
  APP_INSTALL_UPDATE: 'app:install-update',

  WORKSPACE_LIST: 'workspace:list',
  WORKSPACE_PICK_FOLDER: 'workspace:pick-folder',
  WORKSPACE_CREATE: 'workspace:create',
  WORKSPACE_UPDATE: 'workspace:update',
  WORKSPACE_DELETE: 'workspace:delete',
  WORKSPACE_RUN_CHECK: 'workspace:run-check',
  FOLDER_OPEN: 'folder:open',
  FOLDER_LIST: 'folder:list',
  FOLDER_PREVIEW: 'folder:preview',
  FOLDER_PICK: 'folder:pick',
  FOLDER_PARENT: 'folder:parent',

  SESSION_LIST: 'session:list',
  SESSION_SEARCH: 'session:search',
  SESSION_CREATE: 'session:create',
  SESSION_DELETE: 'session:delete',
  SESSION_RENAME: 'session:rename',
  SESSION_GET_MESSAGES: 'session:get-messages',
  SESSION_SEND_MESSAGE: 'session:send-message',
  SESSION_CANCEL_TURN: 'session:cancel-turn',
  SESSION_RESUME: 'session:resume',
  SESSION_GET_PENDING_DIFF: 'session:get-pending-diff',
  SESSION_APPROVE_DIFF: 'session:approve-diff',
  SESSION_REJECT_DIFF: 'session:reject-diff',

  AUTH_GET_STATUS: 'auth:get-status',
  AUTH_SET_API_KEY: 'auth:set-api-key',
  AUTH_START_DEVICE_LOGIN: 'auth:start-device-login',
  AUTH_POLL_DEVICE_LOGIN: 'auth:poll-device-login',
  AUTH_SIGN_OUT: 'auth:sign-out',
  CLOUD_LIST_WORKSPACES: 'cloud:list-workspaces',
  CLOUD_CREATE_WORKSPACE: 'cloud:create-workspace',
  CLOUD_ADD_CODER_AGENT: 'cloud:add-coder-agent',

  CONNECTOR_LIST_LOCAL: 'connector:list-local',
  CONNECTOR_SAVE_LOCAL: 'connector:save-local',
  CONNECTOR_DELETE_LOCAL: 'connector:delete-local',
  CONNECTOR_OAUTH_MCP: 'connector:oauth-mcp',
  CONNECTOR_LIST_CLOUD: 'connector:list-cloud',

  TEAM_GET: 'team:get',
  TEAM_INVITE: 'team:invite',
  TEAM_REVOKE_INVITE: 'team:revokeInvite',
  TEAM_SET_ROLE: 'team:setRole',
  TEAM_REMOVE: 'team:remove',
  VAULT_LIST: 'vault:list',
  VAULT_SET: 'vault:set',
  VAULT_DELETE: 'vault:delete',
  DEPLOY_RUN: 'deploy:run',
  EVALS_LIST: 'evals:list',
  EVALS_READ: 'evals:read',
  EVALS_WRITE: 'evals:write',
  EVALS_CREATE: 'evals:create',
  EVALS_RUN: 'evals:run',

  AGENTS_LIST: 'agents:list',
  AGENTS_READ: 'agents:read',
  AGENTS_WRITE: 'agents:write',
  AGENTS_CREATE: 'agents:create',
  CODER_GET: 'coder:get',
  CODER_SET: 'coder:set',
  TERMINAL_OPEN: 'terminal:open',
  TERMINAL_WRITE: 'terminal:write',
  TERMINAL_RESIZE: 'terminal:resize',
  TERMINAL_CLOSE: 'terminal:close',

  GALLERY_LIST: 'gallery:list',
  GALLERY_INSTALL: 'gallery:install',
  GALLERY_UPGRADE: 'gallery:upgrade',

  FILES_LIST: 'files:list',
  FILES_READ: 'files:read',
  FILES_WRITE: 'files:write',
  FILES_DELETE: 'files:delete',

  MODEL_GET: 'model:get',
  MODEL_SET: 'model:set',
  MODEL_PRICES: 'model:prices',
  MODEL_LIST: 'model:list',

  SKILL_LIST: 'skill:list',
  SKILL_SAVE_LOCAL: 'skill:save-local',
  SKILL_IMPORT_DRY_RUN: 'skill:import-dry-run',
  SKILL_IMPORT_APPLY: 'skill:import-apply',
  SKILL_PICK_ARCHIVE: 'skill:pick-archive',

  FLOW_LIST: 'flow:list',
  FLOW_CREATE: 'flow:create',
  FLOW_UPDATE: 'flow:update',
  FLOW_RUN: 'flow:run',
  RUN_LIST: 'run:list',
  RUN_GET: 'run:get',
  RUN_STOP: 'run:stop',
  INBOX_LIST: 'inbox:list',
  INBOX_DECIDE: 'inbox:decide',

  SCHEDULE_LIST_LOCAL: 'schedule:list-local',
  SCHEDULE_CREATE_LOCAL: 'schedule:create-local',
  SCHEDULE_UPDATE_LOCAL: 'schedule:update-local',
  SCHEDULE_DELETE_LOCAL: 'schedule:delete-local',
  SCHEDULE_RUN_NOW: 'schedule:run-now',
  SCHEDULE_LIST_RUNS: 'schedule:list-runs',
  SCHEDULE_READ_LOG: 'schedule:read-log',
  SCHEDULE_PREVIEW_CRON: 'schedule:preview-cron',
  SCHEDULE_LIST_CLOUD: 'schedule:list-cloud',
  SCHEDULE_TRIGGER_CLOUD: 'schedule:trigger-cloud',

  STATUS_GET: 'status:get',
  STATUS_SET_BUDGET: 'status:set-budget',
  EVENT_STATUS: 'event:status',
  EVENT_OPEN_SESSION: 'event:open-session',
  EVENT_STREAM: 'event:stream',
  EVENT_DIFF_READY: 'event:diff-ready',
  EVENT_TERMINAL_DATA: 'event:terminal-data',
  EVENT_TERMINAL_EXIT: 'event:terminal-exit',
  EVENT_AUTH_REQUIRED: 'event:auth-required',
  EVENT_SCHEDULE_UPDATED: 'event:schedule-updated',
  EVENT_UPDATER_STATUS: 'event:updater-status',
} as const;

export interface SendMessageParams {
  sessionId: string;
  text: string;
  attachments?: string[];
}

export interface KoderDesktopApi {
  app: {
    getSettings: () => Promise<AppSettings>;
    setLocale: (locale: AppLocale) => Promise<AppSettings>;
    setTheme: (theme: ThemeMode) => Promise<AppSettings>;
    setResources: (input: { defaultResources: string; profiles: ResourceProfile[] }) => Promise<AppSettings>;
    setDefaultCloudWorkspace: (workspaceName: string | null) => Promise<AppSettings>;
    openExternal: (url: string) => Promise<void>;
    getUpdaterStatus: () => Promise<UpdaterStatus>;
    installUpdate: () => Promise<{ installed: boolean; reason?: string }>;
  };
  workspaces: {
    list: () => Promise<WorkspaceRecord[]>;
    pickFolder: () => Promise<string | null>;
    create: (input: CreateWorkspaceInput) => Promise<WorkspaceRecord>;
    update: (input: UpdateWorkspaceInput) => Promise<WorkspaceRecord>;
    delete: (id: string) => Promise<void>;
    runCheck: (workspacePath: string) => Promise<{ ok: boolean; output: string }>;
  };
  sessions: {
    list: (workspaceId?: string | null) => Promise<SessionRecord[]>;
    search: (query: string) => Promise<SessionRecord[]>;
    create: (input: {
      workspaceId: string | null;
      mode: SessionMode;
      title: string;
      assistantMode?: boolean;
    }) => Promise<SessionRecord>;
    delete: (sessionId: string) => Promise<void>;
    rename: (input: { id: string; title: string }) => Promise<SessionRecord>;
    getMessages: (sessionId: string) => Promise<MessageRecord[]>;
    sendMessage: (params: SendMessageParams) => Promise<{ accepted: boolean }>;
    cancelTurn: (sessionId: string) => Promise<void>;
    resume: (sessionId: string) => Promise<SessionRecord>;
    getPendingDiff: (sessionId: string) => Promise<PendingDiffBundle | null>;
    approveDiff: (sessionId: string) => Promise<{ ok: boolean }>;
    rejectDiff: (sessionId: string) => Promise<{ ok: boolean }>;
  };
  auth: {
    getStatus: () => Promise<AuthStatus>;
    setApiKey: (input: { serverUrl: string; token: string }) => Promise<AuthStatus>;
    startDeviceLogin: (serverUrl: string) => Promise<CliLoginInit>;
    pollDeviceLogin: (input: { serverUrl: string; id: string }) => Promise<{
      status: 'pending' | 'approved' | 'denied' | 'expired';
      auth?: AuthStatus;
    }>;
    signOut: () => Promise<void>;
    listCloudWorkspaces: () => Promise<CloudWorkspaceOption[]>;
    createCloudWorkspace: (input: {
      name: string;
      withCoder?: boolean;
    }) => Promise<CloudWorkspaceOption>;
    addCoderAgent: (workspaceName: string) => Promise<{ ok: boolean }>;
  };
  connectors: {
    listLocal: () => Promise<LocalConnectorRecord[]>;
    saveLocal: (
      input: Omit<LocalConnectorRecord, 'createdAt'> & { id?: string },
    ) => Promise<LocalConnectorRecord>;
    deleteLocal: (id: string) => Promise<void>;
    connectOauthMcp: (input: {
      workspaceName: string;
      serverName?: string;
    }) => Promise<{ ok: boolean; output: string }>;
    listCloud: (workspaceName: string) => Promise<CloudConnectionSummary>;
  };
  status: {
    get: () => Promise<StatusSnapshot>;
    setBudget: (usd: number | null) => Promise<StatusSnapshot>;
  };
  /** The disk path of a dropped file (empty when the browser gives none). */
  pathForFile: (file: File) => string;
  team: {
    get: () => Promise<TeamSnapshot>;
    invite: (input: TeamInviteInput) => Promise<TeamInviteResult>;
    revokeInvite: (id: string) => Promise<{ ok: boolean }>;
    setRole: (input: { id: string; role: TeamRole }) => Promise<{ ok: boolean }>;
    remove: (id: string) => Promise<{ ok: boolean }>;
  };
  vault: {
    list: (workspaceName: string | null) => Promise<SecretEntry[]>;
    set: (input: { workspaceName: string | null; name: string; value: string }) => Promise<{ ok: boolean }>;
    delete: (input: { workspaceName: string | null; name: string }) => Promise<{ ok: boolean }>;
  };
  deploy: {
    run: (input: { workspaceId: string; action: DeployAction }) => Promise<DeployResult>;
  };
  evals: {
    list: (workspaceId: string) => Promise<EvalFileSummary[]>;
    read: (input: { workspaceId: string; path: string }) => Promise<string>;
    write: (input: { workspaceId: string; path: string; content: string }) => Promise<{ ok: boolean }>;
    create: (input: { workspaceId: string; name: string; agent: string }) => Promise<{ path: string }>;
    run: (input: { workspaceId: string; name: string; lastOnly: boolean }) => Promise<EvalRunResult>;
  };
  agents: {
    list: (workspaceId: string) => Promise<AgentFileSummary[]>;
    read: (input: { workspaceId: string; path: string }) => Promise<string>;
    write: (input: { workspaceId: string; path: string; content: string }) => Promise<{ ok: boolean }>;
    create: (input: { workspaceId: string; base: string; name: string }) => Promise<{ path: string }>;
  };
  coder: {
    get: (workspaceId: string) => Promise<CoderSettings>;
    set: (input: { workspaceId: string; key: 'model' | 'effort'; value: string | null }) => Promise<CoderSettings>;
  };
  terminal: {
    /** Starts koder's own interactive session in the folder the app works in: the project's, or the chat folder when there is none. */
    open: (input: { workspaceId: string | null; cols: number; rows: number }) => Promise<{ id: string; cwd: string }>;
    write: (input: { id: string; data: string }) => Promise<void>;
    resize: (input: { id: string; cols: number; rows: number }) => Promise<void>;
    close: (id: string) => Promise<void>;
  };
  gallery: {
    list: (workspaceId: string | null) => Promise<GalleryEntry[]>;
    install: (input: { workspaceId: string; name: string; overwrite?: boolean }) => Promise<GalleryInstallResult>;
    upgrade: (name: string) => Promise<{ ok: boolean; output: string }>;
  };
  folders: {
    /** Opens the folder of a project or conversation in Finder / File Explorer. */
    open: (target: FolderTarget, path?: string) => Promise<{ ok: boolean; path: string }>;
    /** One level of the folder, read-only. `path` is relative to it ('' for the folder itself). */
    list: (target: FolderTarget, path: string) => Promise<{ entries: BrowseEntry[]; truncated: boolean; root: string }>;
    /** The system's folder picker, starting in `from`'s folder. Null when cancelled. */
    pick: (from: FolderTarget) => Promise<{ target: FolderTarget; path: string } | null>;
    /** The folder one level up from `from`. Null at the top of the disk. */
    parent: (from: FolderTarget) => Promise<{ target: FolderTarget; path: string } | null>;
    preview: (target: FolderTarget, path: string) => Promise<BrowsePreview>;
  };
  files: {
    list: (workspaceId: string) => Promise<ProjectFileEntry[]>;
    read: (input: { workspaceId: string; path: string }) => Promise<{ content: string; editable: boolean }>;
    write: (input: { workspaceId: string; path: string; content: string }) => Promise<{ ok: boolean }>;
    remove: (input: { workspaceId: string; path: string }) => Promise<{ ok: boolean }>;
  };
  models: {
    get: () => Promise<ModelConfig>;
    set: (input: ModelChoiceInput) => Promise<{ ok: boolean; output: string }>;
    prices: () => Promise<{ ok: boolean; output: string }>;
    /** The platform's model list, from GET /v1/models. */
    list: () => Promise<CloudModelInfo[]>;
  };
  skills: {
    list: (workspaceId: string | null) => Promise<SkillSummary[]>;
    saveLocal: (input: {
      workspaceId: string;
      name: string;
      content: string;
    }) => Promise<SkillSummary>;
    pickArchive: () => Promise<string | null>;
    importDryRun: (input: {
      workspaceId: string | null;
      source: string;
    }) => Promise<SkillImportDryRunResult>;
    importApply: (input: {
      workspaceId: string | null;
      source: string;
      overwrite?: boolean;
    }) => Promise<{ ok: boolean; output: string }>;
  };
  flows: {
    list: (workspaceName: string) => Promise<FlowSummary[]>;
    create: (input: {
      workspaceName: string;
      name: string;
      pattern: 'pipeline' | 'review-loop' | 'fan-out' | 'debate' | 'router';
    }) => Promise<FlowSummary>;
    update: (input: {
      workspaceName: string;
      flowName: string;
      edit: Record<string, unknown>;
    }) => Promise<{ ok: boolean }>;
    run: (input: {
      workspaceName: string;
      flowName: string;
      task?: string;
      test?: boolean;
    }) => Promise<{ ok: boolean; runId: string }>;
    listRuns: (workspaceName: string) => Promise<RunSummary[]>;
    getRun: (input: { workspaceName: string; runId: string }) => Promise<RunDetail>;
    stopRun: (input: { workspaceName: string; runId: string }) => Promise<void>;
    listInbox: (workspaceName?: string) => Promise<InboxItem[]>;
    decideInbox: (input: {
      workspaceName: string;
      runId?: string;
      inboxId: string;
      action: 'approve' | 'deny' | 'answer' | 'dismiss';
      answerText?: string;
    }) => Promise<{ ok: boolean }>;
  };
  schedules: {
    listLocal: () => Promise<LocalScheduleRecord[]>;
    createLocal: (input: CreateLocalScheduleInput) => Promise<LocalScheduleRecord>;
    updateLocal: (input: UpdateLocalScheduleInput) => Promise<LocalScheduleRecord>;
    deleteLocal: (id: string) => Promise<void>;
    runNow: (id: string) => Promise<ScheduleRunRecord>;
    listRuns: (scheduleId?: string) => Promise<ScheduleRunRecord[]>;
    readLog: (logPath: string) => Promise<string>;
    previewCron: (input: {
      cronExpr: string;
      timezone?: string;
      count?: number;
    }) => Promise<{ valid: boolean; upcoming: string[]; error?: string }>;
    listCloud: () => Promise<CloudScheduleItem[]>;
    triggerCloud: () => Promise<{ ok: boolean; fired: number }>;
  };
  events: {
    onStatus: (listener: (status: StatusSnapshot) => void) => () => void;
    onOpenSession: (listener: (sessionId: string) => void) => () => void;
    onStream: (listener: (packet: RendererStreamPacket) => void) => () => void;
    onDiffReady: (listener: (diff: PendingDiffBundle) => void) => () => void;
    onTerminalData: (listener: (packet: { id: string; data: string }) => void) => () => void;
    onTerminalExit: (listener: (packet: { id: string; code: number | null }) => void) => () => void;
    onAuthRequired: (listener: () => void) => () => void;
    onScheduleUpdated: (listener: () => void) => () => void;
    onUpdaterStatus: (listener: (status: UpdaterStatus) => void) => () => void;
  };
}
