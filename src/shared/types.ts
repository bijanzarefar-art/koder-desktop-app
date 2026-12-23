export type AppLocale = 'fa' | 'en';
export type ThemeMode = 'light' | 'dark';
export type TextDirection = 'rtl' | 'ltr';
export type AppModule = 'chat' | 'code' | 'connectors' | 'skills' | 'flows' | 'schedules';

export type WorkspaceMode = 'local' | 'cloud';
export type PermissionPolicy = 'ask' | 'auto_approve';
/** `default` (follow the app's default profile) or a spec such as `balanced`, `off`, `cpu=2,memory=4Gi`. */
export type ResourcePreset = string;

/** A named CPU/memory limit the user saved. */
export interface ResourceProfile {
  name: string;
  spec: string;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  localPath: string;
  cloudWorkspace: string | null;
  defaultMode: WorkspaceMode;
  permissionPolicy: PermissionPolicy;
  resourcePreset: ResourcePreset;
  localOnly: boolean;
  /** Let koder in this project's chat run a command outside its sandbox (ssh, the local network) when the sandbox refuses it. */
  allowOutsideSandbox: boolean;
  pinned: boolean;
  lastOpenedAt: number;
}

export interface CreateWorkspaceInput {
  name: string;
  localPath: string;
  cloudWorkspace?: string | null;
  defaultMode?: WorkspaceMode;
  permissionPolicy?: PermissionPolicy;
  resourcePreset?: ResourcePreset;
  localOnly?: boolean;
  allowOutsideSandbox?: boolean;
  pinned?: boolean;
}

export interface UpdateWorkspaceInput {
  id: string;
  name?: string;
  cloudWorkspace?: string | null;
  defaultMode?: WorkspaceMode;
  permissionPolicy?: PermissionPolicy;
  resourcePreset?: ResourcePreset;
  localOnly?: boolean;
  allowOutsideSandbox?: boolean;
  pinned?: boolean;
}

export type SessionMode = 'chat' | 'code';

export interface SessionRecord {
  id: string;
  workspaceId: string | null;
  mode: SessionMode;
  title: string;
  koderContextId: string | null;
  assistantMode: boolean;
  crashed: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ToolEventRecord {
  id: string;
  callId?: string;
  tool: string;
  agent: string;
  subagent?: boolean;
  status: 'running' | 'completed' | 'error';
  ms?: number;
  timestamp: string;
  inputPreview?: string;
  outputPreview?: string;
}

export interface MessageContentPayload {
  text: string;
  attachments?: string[];
  error?: string;
  costUsd?: number;
  runId?: string;
  applied?: boolean;
}

export interface MessageRecord {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: MessageContentPayload;
  toolEvents: ToolEventRecord[];
  createdAt: number;
}

export type KoderStreamEvent =
  | {
      type: 'system';
      subtype: string;
      schema?: number;
      session_id?: string;
      project?: string;
      agent?: string;
      folder?: string;
      where?: WorkspaceMode;
      version?: string;
    }
  | {
      type: 'message';
      agent: string;
      subagent?: boolean;
      t?: string;
      text: string;
    }
  | {
      type: 'tool_call';
      agent: string;
      subagent?: boolean;
      t?: string;
      call?: string;
      tool: string;
      input?: unknown;
    }
  | {
      type: 'tool_result';
      agent: string;
      subagent?: boolean;
      t?: string;
      call?: string;
      tool: string;
      ms: number;
      error?: boolean;
      output?: unknown;
    }
  | {
      type: 'error';
      agent?: string;
      t?: string;
      text: string;
    }
  | {
      type: 'result';
      schema?: number;
      status: 'completed' | 'failed' | 'cancelled';
      is_error: boolean;
      result: string;
      session_id?: string;
      run_id?: string;
      cost_usd?: number;
      applied?: boolean;
      where?: WorkspaceMode;
      error?: string;
    };

export interface RendererStreamPacket {
  sessionId: string;
  event: KoderStreamEvent;
}

export interface DiffFileEntry {
  path: string;
  status: 'added' | 'modified' | 'deleted';
  additions: number;
  deletions: number;
  patch: string;
}

export interface PendingDiffBundle {
  sessionId: string;
  workspaceId: string;
  workspacePath: string;
  createdAt: number;
  files: DiffFileEntry[];
  isGitRepo: boolean;
}

export type MissedSchedulePolicy = 'skip' | 'run_once';

export interface LocalScheduleRecord {
  id: string;
  name: string;
  workspaceId: string;
  prompt: string;
  cronExpr: string;
  timezone: string;
  permissionPolicy: PermissionPolicy;
  missedPolicy: MissedSchedulePolicy;
  timeoutSec: number;
  enabled: boolean;
  nextRunAt: number | null;
}

export interface CreateLocalScheduleInput {
  name: string;
  workspaceId: string;
  prompt: string;
  cronExpr: string;
  timezone?: string;
  permissionPolicy?: PermissionPolicy;
  missedPolicy?: MissedSchedulePolicy;
  timeoutSec?: number;
  enabled?: boolean;
}

export interface UpdateLocalScheduleInput {
  id: string;
  name?: string;
  workspaceId?: string;
  prompt?: string;
  cronExpr?: string;
  timezone?: string;
  permissionPolicy?: PermissionPolicy;
  missedPolicy?: MissedSchedulePolicy;
  timeoutSec?: number;
  enabled?: boolean;
}

export type ScheduleRunStatus = 'running' | 'completed' | 'failed' | 'timed_out' | 'skipped';

export interface ScheduleRunRecord {
  id: string;
  scheduleId: string;
  status: ScheduleRunStatus;
  startedAt: number;
  finishedAt: number | null;
  summary: string | null;
  logPath: string | null;
  errorText: string | null;
}

export type McpTransport = 'stdio' | 'sse' | 'streamable_http';

export interface LocalConnectorRecord {
  id: string;
  name: string;
  transport: McpTransport;
  target: string;
  args: string[];
  envKeys: string[];
  enabled: boolean;
  createdAt: number;
}

export interface CloudConnectionSummary {
  remotes: Array<{
    name: string;
    card: string;
    origin?: string;
    secret?: string;
    agents: string[];
    file: string;
  }>;
  mcpServers: Array<{
    name: string;
    transport: 'http' | 'stdio';
    target: string;
    authenticated: boolean;
    agents: string[];
    file: string;
  }>;
  apis: Array<{
    name: string;
    kind: string;
    target: string;
    methods?: string[];
    authenticated: boolean;
    agents: string[];
    file: string;
  }>;
  sites: Array<{ host: string; from: string }>;
}

export interface SkillSummary {
  name: string;
  scope: 'local' | 'cloud';
  /** 'skill' = a SKILL.md folder, 'command' = a `.claude/commands/<name>.md` file. */
  kind?: 'skill' | 'command';
  path: string;
  description: string;
  argumentHint?: string;
  content: string;
}

export interface SkillImportDryRunResult {
  kind: 'skill';
  dryRun: true;
  name: string;
  originalName?: string;
  source?: string;
  files: Array<{ path: string; bytes: number }>;
  findings: Array<{
    rule: string;
    level: 'block' | 'confirm' | 'info';
    file: string;
    line?: number;
    message: string;
  }>;
  installable: boolean;
  blocking?: boolean;
  clash?: boolean;
  refusal?: string | null;
  digest?: string;
}

export interface FlowStep {
  at: number;
  target: string;
  instruction?: string;
  options?: string[];
  subflow?: boolean;
}

export interface FlowSummary {
  name: string;
  pattern?: string;
  trigger?: string;
  description?: string;
  agents: FlowStep[];
  rawMarkdown?: string;
}

export interface RunSummary {
  id: string;
  flow: string;
  status: string;
  outcome?: string;
  verdict?: string | null;
  startedAt: string;
  finishedAt?: string | null;
  costUsd?: number | null;
  chargedUsd?: number | null;
  agents?: Array<{
    agent: string;
    status: string;
    costUsd?: number;
  }>;
  failure?: {
    agent?: string;
    reason?: string;
    message?: string;
    fix?: string;
  } | null;
}

export interface InboxItem {
  id: string;
  kind: 'approval' | 'question' | 'issue' | 'proposal' | 'run';
  bucket: 'mine' | 'started' | 'team';
  why?: string;
  workspace: string;
  title: string;
  detail: string;
  at: string;
  href?: string;
  read: boolean;
  dismissed: boolean;
  runId?: string;
}

export interface CloudScheduleItem {
  workspace: string;
  flow: string;
  cron: string;
  timezone?: string;
  valid: boolean;
  upcoming: string[];
  enabled?: boolean;
}

export interface AuthStatus {
  connected: boolean;
  serverUrl: string;
  account?: string;
  email?: string;
  role?: string;
  error?: string;
}

export interface CloudWorkspaceOption {
  name: string;
  description?: string;
  hasCoder: boolean;
}

export interface CliLoginInit {
  id: string;
  code: string;
  verifyUrl: string;
  expiresAt: string;
  interval: number;
}

export interface UpdaterStatus {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'deferred' | 'error';
  version?: string;
  message?: string;
}

export interface AppSettings {
  locale: AppLocale;
  theme: ThemeMode;
  serverUrl: string;
  defaultCloudWorkspace: string | null;
  trayPaused: boolean;
  /** The spec projects follow when they are set to `default`. */
  defaultResources: string;
  /** The user's own named profiles, beside the built-in ones. */
  resourceProfiles: ResourceProfile[];
}

/** Providers the Desktop app offers first; koder knows more (`foldrun docs providers`). */
export type ModelProvider = 'anthropic' | 'openai';

export interface ModelConfig {
  ok: boolean;
  error?: string;
  /** Raw text when the platform's answer was not JSON we know. */
  text?: string;
  /** Who supplies the model: foldrun's own keys (billed in credits) or the account's own key. */
  source?: 'foldrun' | 'own';
  /** On foldrun's models: which provider. */
  supply?: string;
  /** On the account's own key: which provider. */
  provider?: string;
  keyLast4?: string;
  /** False where the platform admin has turned bring-your-own-key off (hosted platform default). */
  byokEnabled?: boolean;
  choiceVersion?: number;
}

export type ModelChoiceInput =
  | { kind: 'foldrun'; provider: ModelProvider; ifVersion?: number }
  | { kind: 'own'; ifVersion?: number }
  | { kind: 'remove-key'; ifVersion?: number }
  | { kind: 'key'; provider: ModelProvider; key: string; use: boolean };

/** One model the platform offers, read from GET /v1/models (Anthropic's ModelInfo shape). */
export interface CloudModelInfo {
  /** The id an agent's `model:` line takes, as the platform lists it. */
  id: string;
  /** Human name from `display_name`, falling back to the id. */
  displayName: string;
  /** When the model was made (`created_at`). */
  createdAt?: string;
  /** Retired models are left out of the list; active and deprecated ones are listed. */
  lifecycle?: 'active' | 'deprecated' | 'retired';
}

export type StatusSessionState = 'idle' | 'running' | 'waiting';

export interface StatusSnapshot {
  total: number;
  running: number;
  waiting: number;
  /** Cost of the chats run in this app session, in USD. */
  costUsd: number;
  budgetUsd: number | null;
  budgetLevel: 'none' | 'ok' | 'near' | 'over';
  sessions: Array<{ sessionId: string; state: StatusSessionState; msg: string; costUsd: number }>;
}

export interface StatusNotice {
  kind: 'completed' | 'failed' | 'approval';
  sessionId: string;
  text: string;
}

export interface RunEventRecord {
  type: string;
  tool?: string;
  ms?: number;
  text?: string;
  error?: boolean;
}

export interface RunStepDetail {
  index: number;
  agent: string;
  status: string;
  conclusion?: string;
  result?: string;
  costUsd?: number;
  turns?: number;
  events: RunEventRecord[];
}

export interface RunDetail {
  id: string;
  flow?: string;
  status: string;
  summary?: string;
  startedAt?: string;
  finishedAt?: string | null;
  costUsd?: number;
  failure?: string;
  steps: RunStepDetail[];
}

/** A project or a conversation, named by id: the app finds its folder itself. */
export type FolderTarget = { kind: 'workspace' | 'session' | 'folder'; id: string };

/** One item of a folder being browsed (read-only). */
export interface BrowseEntry {
  name: string;
  kind: 'dir' | 'file';
  size: number;
}

export type BrowsePreview =
  | { kind: 'text'; size: number; content: string; truncated: boolean }
  | { kind: 'binary'; size: number };

export interface ProjectFileEntry {
  /** Relative to the project folder, with forward slashes. */
  path: string;
  area: 'root' | 'knowledge' | 'memory' | 'state' | 'storage' | string;
  size: number;
  mtimeMs: number;
}

export interface GalleryEntry {
  name: string;
  kind: 'tools' | 'skills' | 'scripts';
  title: string;
  description: string;
  /** The account's own copy: null when it keeps none, else the platform's note (e.g. "current"/"outdated"). */
  accountCopy: string | null;
  /** Skills only: already in this project's skills/ folder. */
  installedInProject: boolean;
  installable: boolean;
}

export type GalleryInstallResult =
  | { ok: true; written: number }
  | { ok: false; reason: 'exists' | 'invalid' | 'empty' | 'too-large' | 'not-found' | 'no-project' };

export interface AgentFileSummary {
  /** Relative to the project folder. */
  path: string;
  folder: string;
  name: string;
  description: string;
  model?: string;
  tools: string[];
  hasFrontmatter: boolean;
  nameMatchesFolder: boolean;
}

export interface EvalFileSummary {
  path: string;
  file: string;
  name: string;
  target?: string;
  targetKind: 'agent' | 'flow';
  trigger?: string;
  /** False for a live-run grader or a saved-inputs file: nothing to run. */
  runnable: boolean;
  cases: Array<{ name: string; checks: number }>;
}

export interface EvalCaseResult {
  name: string;
  status: 'pass' | 'fail';
}

export interface EvalRunResult {
  ok: boolean;
  /** True when the CLI could not run (not a failing case). */
  error?: boolean;
  cases: EvalCaseResult[];
  output: string;
}

export type DeployAction =
  | { kind: 'status' | 'history' | 'preview'; target: string }
  | { kind: 'deploy'; target: string; confirmName: string; allowDelete?: boolean }
  | { kind: 'restore-preview'; target: string; path: string; revision: string }
  | { kind: 'restore'; target: string; path: string; revision: string; confirmName: string };

export interface DeployResult {
  ok: boolean;
  output: string;
  revisions: string[];
}

export interface SecretEntry {
  name: string;
  /** Where it is set; unknown when the platform does not say. */
  scope?: 'account' | 'workspace';
  sites: string[];
}

export type TeamRole = 'viewer' | 'editor' | 'admin';

export interface TeamMember {
  id: string;
  email: string;
  /** owner is shown, never set from here. */
  role: TeamRole | 'owner';
  /** null: every project. */
  workspaces: string[] | null;
  joinedAt?: string;
}

export interface TeamInvite {
  id: string;
  /** null: a link anyone may use. */
  email: string | null;
  role: string;
  workspaces: string[] | null;
  status: string;
  expiresAt?: string;
}

export interface TeamSnapshot {
  members: TeamMember[];
  invites: TeamInvite[];
}

export interface TeamInviteInput {
  email: string;
  role: TeamRole;
  /** Omitted: every project. */
  workspaces?: string[];
  send: boolean;
}

export interface TeamInviteResult {
  id: string;
  /** The copy link, absolute. */
  link: string;
  sent: boolean;
  sendError?: string;
}

/** A project's model and effort, kept in its coder agent file. */
export interface CoderSettings {
  /** False until koder has created `agents/coder/agent.md` (on the first message). */
  exists: boolean;
  model?: string;
  effort?: string;
}
