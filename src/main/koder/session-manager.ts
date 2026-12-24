import { resolveResources } from '../../shared/resources';
import {
  clipToolPreview,
  TOOL_INPUT_PREVIEW_MAX,
  TOOL_OUTPUT_PREVIEW_MAX,
  toolInputText,
  toolOutputText,
} from '../../shared/tool-preview';
import { randomUUID } from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import type {
  KoderStreamEvent,
  PendingDiffBundle,
  RendererStreamPacket,
  SessionRecord,
  ToolEventRecord,
} from '../../shared/types';
import type { SessionStore, SettingsReader, ProjectLookup } from '../ports/stores';
import { redactSecrets, SECRET_KEYS, type SecretStore } from '../security/secret-store';
import { DiffEngine } from './diff-engine';
import { HOME_PROJECT_CODE_ERROR, isHomeDirectory, resolveKoderEntry } from './paths';
import { cloudTargetError, resolveCloudTarget, type CloudProjects } from './cloud-target';
import { buildKoderArgs, chatToolIoEnv, outsideSandboxEnv, PermissionGateMachine } from './permission-gate';
import { ProcessTreeManager } from './process-tree';
import { StreamJsonParser } from './stream-parser';

interface ActiveTurnState {
  child: ChildProcess;
  sessionId: string;
  cancelled: boolean;
  assistantTextChunks: string[];
  toolEvents: ToolEventRecord[];
  stderrLines: string[];
  /** Plain "✗ ..." and "why: ..." lines koder prints on stdout. */
  reasonLines: string[];
  /** A failed result from koder, kept until koder exits so its stderr can be added to the error. */
  heldFailure?: Extract<KoderStreamEvent, { type: 'result' }>;
  finished: boolean;
}

export interface SessionManagerCallbacks {
  onStreamEvent: (packet: RendererStreamPacket) => void;
  onDiffReady: (bundle: PendingDiffBundle) => void;
  onDiffResolved?: (sessionId: string) => void;
  onAuthRequired: () => void;
}

export class SessionManager {
  private readonly activeTurns = new Map<string, ActiveTurnState>();
  /** Sessions whose turn is being prepared: koder is not running yet, but a second send must already wait. */
  private readonly starting = new Set<string>();
  private readonly gate = new PermissionGateMachine();
  private readonly diffEngine = new DiffEngine();

  constructor(
    private readonly repos: SessionStore & SettingsReader & ProjectLookup,
    private readonly secretStore: SecretStore,
    private readonly processTree: ProcessTreeManager,
    private readonly callbacks: SessionManagerCallbacks,
    private readonly defaultChatDir: string = os.tmpdir(),
    private readonly cloudProjects?: CloudProjects,
  ) {}

  hasActiveRuns(): boolean {
    return this.activeTurns.size > 0 || this.starting.size > 0;
  }

  getPendingDiff(sessionId: string): PendingDiffBundle | null {
    return this.diffEngine.getPending(sessionId);
  }

  approveDiff(sessionId: string): void {
    if (this.activeTurns.has(sessionId) || this.starting.has(sessionId)) {
      throw new Error('A turn is running in this conversation: approve its changes when it ends');
    }
    this.diffEngine.approvePending(sessionId);
    this.callbacks.onDiffResolved?.(sessionId);
    if (this.gate.getState(sessionId) === 'awaiting_approval') {
      this.gate.approve(sessionId);
    }
  }

  rejectDiff(sessionId: string): void {
    if (this.activeTurns.has(sessionId) || this.starting.has(sessionId)) {
      throw new Error('A turn is running in this conversation: reject its changes when it ends');
    }
    this.diffEngine.rejectAndRevert(sessionId);
    this.callbacks.onDiffResolved?.(sessionId);
    if (this.gate.getState(sessionId) === 'awaiting_approval') {
      this.gate.reject(sessionId);
    }
  }

  resumeSession(sessionId: string): SessionRecord {
    return this.repos.updateSessionMeta(sessionId, { crashed: false });
  }

  async cancelTurn(sessionId: string): Promise<void> {
    const active = this.activeTurns.get(sessionId);
    if (!active) return;
    active.cancelled = true;
    const closedPromise = new Promise<void>((resolve) => {
      active.child.once('close', () => resolve());
      setTimeout(resolve, 1000);
    });
    await this.processTree.killProcessTree(active.child.pid);
    await closedPromise;
    this.activeTurns.delete(sessionId);
  }

  async shutdown(): Promise<void> {
    for (const active of this.activeTurns.values()) {
      active.cancelled = true;
    }
    await this.processTree.killAll();
    this.activeTurns.clear();
  }

  async sendMessage(params: {
    sessionId: string;
    text: string;
    attachments?: string[];
  }): Promise<{ accepted: boolean }> {
    const session = this.repos.getSession(params.sessionId);
    if (!session) {
      throw new Error(`Session not found: ${params.sessionId}`);
    }
    if (this.activeTurns.has(session.id) || this.starting.has(session.id)) {
      throw new Error('A turn is already running for this session');
    }
    this.starting.add(session.id);
    try {
      return await this.startTurn(session, params);
    } finally {
      this.starting.delete(session.id);
    }
  }

  private async startTurn(
    session: SessionRecord,
    params: { text: string; attachments?: string[] },
  ): Promise<{ accepted: boolean }> {
    const project = session.projectId ? this.repos.getProject(session.projectId) : null;
    // koder refuses to run in the home folder (it holds foldrun's sign-in). Chat turns fall back
    // to the app's own chat folder like a project-less chat; code turns are refused up front so
    // the diff view never points at a folder koder did not work in.
    const homeProject = Boolean(project && isHomeDirectory(project.localPath));
    if (project && homeProject && session.mode === 'code') {
      this.repos.addMessage({
        sessionId: session.id,
        role: 'assistant',
        content: { text: '', error: HOME_PROJECT_CODE_ERROR },
        toolEvents: [],
      });
      this.callbacks.onStreamEvent({
        sessionId: session.id,
        event: { type: 'result', status: 'failed', is_error: true, result: '', error: HOME_PROJECT_CODE_ERROR },
      });
      return { accepted: false };
    }
    const projectPath = project && !homeProject ? project.localPath : this.defaultChatDir;
    if (!project || homeProject) {
      fs.mkdirSync(projectPath, { recursive: true });
    } else if (!fs.existsSync(projectPath)) {
      throw new Error(`Project folder does not exist: ${projectPath}`);
    }

    if (session.mode === 'code' && project) {
      await this.diffEngine.capturePreTurnSnapshot(session.id, project.localPath);
    }

    // Persist user turn in SQLite first
    this.repos.addMessage({
      sessionId: session.id,
      role: 'user',
      content: {
        text: params.text,
        attachments: params.attachments,
      },
    });

    const settings = this.repos.getAppSettings();
    const token = this.secretStore.getSecret(SECRET_KEYS.FOLDRUN_TOKEN);
    const koderEntry = resolveKoderEntry();

    const permissionPolicy = project?.permissionPolicy ?? 'ask';
    const cloudTarget = await resolveCloudTarget({
      boundProject: project?.cloudProject ?? null,
      defaultProject: settings.defaultCloudProject,
      serverUrl: settings.serverUrl,
      permissionPolicy,
      projects: this.cloudProjects,
    });
    if (cloudTarget.kind === 'missing-project' || cloudTarget.kind === 'missing-coder') {
      const error = cloudTargetError(cloudTarget);
      this.repos.addMessage({
        sessionId: session.id,
        role: 'assistant',
        content: { text: '', error },
        toolEvents: [],
      });
      this.callbacks.onStreamEvent({
        sessionId: session.id,
        event: { type: 'result', status: 'failed', is_error: true, result: '', error },
      });
      return { accepted: false };
    }

    const args = buildKoderArgs({
      projectPath,
      mode: project?.defaultMode ?? 'local',
      permissionPolicy,
      resourcePreset: resolveResources(project?.resourcePreset, settings),
      localOnly: project?.localOnly ?? false,
      cloudProject: cloudTarget.kind === 'ready' ? cloudTarget.project : null,
      contextId: session.koderContextId,
      continueSession: Boolean(session.crashed && !session.koderContextId),
    });

    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      FOLDRUN_URL: settings.serverUrl,
      ...(token ? { FOLDRUN_TOKEN: token } : {}),
      // A scripted turn has nobody to approve bash_outside: the patched bundled koder reads this
      // (the project's "commands outside the sandbox in chat" setting, on unless turned off).
      ...outsideSandboxEnv(project?.allowOutsideSandbox),
      // The patched bundled koder then sends each local tool call's input and result's output, so
      // the chat's tool rows open to show them (the app stores a redacted, clipped preview).
      ...chatToolIoEnv(),
    };

    const spawnCmd = koderEntry === 'koder' ? 'koder' : process.execPath;
    const spawnArgs = koderEntry === 'koder' ? args : [koderEntry, ...args];

    const child = this.processTree.spawnDetachedGroup(spawnCmd, spawnArgs, {
      cwd: projectPath,
      env: childEnv,
    });

    const turnState: ActiveTurnState = {
      child,
      sessionId: session.id,
      cancelled: false,
      assistantTextChunks: [],
      toolEvents: [],
      stderrLines: [],
      reasonLines: [],
      finished: false,
    };
    this.activeTurns.set(session.id, turnState);

    const parser = new StreamJsonParser();

    const handleEvent = (ev: KoderStreamEvent, flushing = false) => {
      // What the renderer gets for the live view: a tool call's input and a tool result's output
      // are sent as their redacted, clipped preview, never the raw value.
      let forwarded: KoderStreamEvent = ev;
      if (!flushing && ev.type === 'result' && ev.is_error && ev.error && ev.status !== 'cancelled') {
        turnState.heldFailure = ev;
        return;
      }
      if (ev.type === 'system' && ev.session_id) {
        this.repos.updateSessionMeta(session.id, {
          koderContextId: ev.session_id,
          crashed: false,
        });
      } else if (ev.type === 'message') {
        turnState.assistantTextChunks.push(ev.text);
      } else if (ev.type === 'tool_call') {
        const inputText = toolInputText(ev.input);
        const inputPreview =
          inputText !== undefined
            ? clipToolPreview(
                redactSecrets(inputText, this.secretStore.listAllSecretValues()),
                TOOL_INPUT_PREVIEW_MAX,
              )
            : undefined;
        turnState.toolEvents.push({
          id: ev.call ?? randomUUID(),
          callId: ev.call,
          tool: ev.tool,
          agent: ev.agent,
          subagent: ev.subagent,
          status: 'running',
          timestamp: ev.t ?? new Date().toISOString(),
          inputPreview,
        });
        forwarded = { ...ev, ...(inputPreview !== undefined ? { input: inputPreview } : {}) };
      } else if (ev.type === 'tool_result') {
        const existing = turnState.toolEvents.find(
          (t) => (ev.call && t.callId === ev.call) || (t.tool === ev.tool && t.status === 'running'),
        );
        const outputText = toolOutputText(ev.output);
        const outputPreview =
          outputText !== undefined
            ? clipToolPreview(
                redactSecrets(outputText, this.secretStore.listAllSecretValues()),
                TOOL_OUTPUT_PREVIEW_MAX,
              )
            : undefined;
        if (existing) {
          existing.status = ev.error ? 'error' : 'completed';
          existing.ms = ev.ms;
          existing.outputPreview = outputPreview;
        } else {
          turnState.toolEvents.push({
            id: ev.call ?? randomUUID(),
            callId: ev.call,
            tool: ev.tool,
            agent: ev.agent,
            subagent: ev.subagent,
            status: ev.error ? 'error' : 'completed',
            ms: ev.ms,
            timestamp: ev.t ?? new Date().toISOString(),
            outputPreview,
          });
        }
        forwarded = { ...ev, ...(outputPreview !== undefined ? { output: outputPreview } : {}) };
      } else if (ev.type === 'result') {
        turnState.finished = true;
        if (ev.session_id) {
          this.repos.updateSessionMeta(session.id, {
            koderContextId: ev.session_id,
            crashed: false,
          });
        }
        const finalText = ev.result || turnState.assistantTextChunks.join('\n\n');
        this.repos.addMessage({
          sessionId: session.id,
          role: 'assistant',
          content: {
            text: redactSecrets(finalText, this.secretStore.listAllSecretValues()),
            error: ev.error
              ? redactSecrets(ev.error, this.secretStore.listAllSecretValues())
              : undefined,
            costUsd: ev.cost_usd,
            runId: ev.run_id,
            applied: ev.applied,
          },
          toolEvents: turnState.toolEvents,
        });
      }

      this.callbacks.onStreamEvent({
        sessionId: session.id,
        event: forwarded,
      });
    };

    child.stdout?.on('data', (chunk: string) => {
      collectReasonLines(chunk, turnState);
      for (const ev of parser.push(chunk)) {
        handleEvent(ev);
      }
    });

    child.stderr?.on('data', (chunk: string) => {
      const text = redactSecrets(chunk, this.secretStore.listAllSecretValues());
      turnState.stderrLines.push(text);
      if (/\b401\b|authentication_error|key_revoked|key_expired/i.test(text)) {
        this.callbacks.onAuthRequired();
      }
    });

    child.once('close', async (code) => {
      for (const ev of parser.flush()) {
        handleEvent(ev);
      }
      this.activeTurns.delete(session.id);

      if (turnState.heldFailure && !turnState.finished) {
        const held = turnState.heldFailure;
        handleEvent({ ...held, error: withStderr(held.error ?? '', [...turnState.stderrLines, ...turnState.reasonLines].join('\n')) }, true);
      }

      if (!turnState.finished) {
        const stderrSummary = [...turnState.stderrLines, ...turnState.reasonLines].join('\n').trim();
        const isCancelled = turnState.cancelled;
        if (!isCancelled) {
          this.repos.updateSessionMeta(session.id, { crashed: true });
        }
        const syntheticResult: KoderStreamEvent = {
          type: 'result',
          status: isCancelled ? 'cancelled' : 'failed',
          is_error: !isCancelled,
          result: turnState.assistantTextChunks.join('\n\n'),
          error: isCancelled
            ? 'Turn cancelled'
            : stderrSummary || `koder process exited unexpectedly (code ${String(code)})`,
        };
        handleEvent(syntheticResult, true);
      }

      if (session.mode === 'code' && project) {
        const diffBundle = await this.diffEngine.computePostTurnDiff(
          session.id,
          project.id,
          project.localPath,
        );
        if (diffBundle && this.gate.requiresManualApproval(project.permissionPolicy, true)) {
          this.gate.markPending(session.id);
          this.callbacks.onDiffReady(diffBundle);
        } else if (diffBundle) {
          this.callbacks.onDiffReady(diffBundle);
        }
      }
    });

    const attachmentNote =
      params.attachments && params.attachments.length > 0
        ? `\n\n[Attached files: ${params.attachments.join(', ')}]`
        : '';

    const payload = JSON.stringify({
      type: 'user',
      text: `${params.text}${attachmentNote}`,
    });

    child.stdin?.write(`${payload}\n`, 'utf8');
    child.stdin?.end();

    return { accepted: true };
  }
}

/**
 * koder prints why a turn failed ("✗ ..." and "why: ...") as plain lines on stdout beside the JSON
 * events, which the parser skips. Keep those lines so the error can say why.
 */
export function collectReasonLines(text: string, state: { reasonLines: string[] }): void {
  for (const raw of text.split('\n')) {
    // eslint-disable-next-line no-control-regex
    const line = raw.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '').trim();
    if (!line || line.startsWith('{')) continue;
    if (/^(✗|why:)/i.test(line) && !state.reasonLines.includes(line)) state.reasonLines.push(line);
  }
}

/** koder's error text with what it wrote on stderr, which is where it says why a turn did not finish. */
export function withStderr(error: string, stderr: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = stderr.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '').trim();
  if (!clean || error.includes(clean)) return error;
  // koder repeats the same failure on stderr behind a "✗ " marker: don't show it twice.
  const plain = clean
    .split('\n')
    .map((line) => line.replace(/^[✗✔•]\s*/u, '').trim())
    .filter(Boolean)
    .join('\n');
  if (!plain || error.includes(plain)) return error;
  const tail = clean.length > 2000 ? `…${clean.slice(-2000)}` : clean;
  return `${error}\n\n${tail}`;
}
