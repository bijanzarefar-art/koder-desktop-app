import os from 'node:os';
import type {
  RunDetail,
  CliLoginInit,
  CloudConnectionSummary,
  CloudModelInfo,
  CloudScheduleItem,
  FlowSummary,
  InboxItem,
  RunSummary,
  SecretEntry,
  TeamInvite,
  TeamInviteInput,
  TeamInviteResult,
  TeamMember,
  TeamRole,
  TeamSnapshot,
  SkillImportDryRunResult,
} from '../../shared/types';
import { SECRET_KEYS, type SecretStore } from '../security/secret-store';

export interface FoldrunErrorDetail {
  code?: string;
  fix?: string;
  command?: string;
  command_kind?: string;
  docs?: string;
}

export class FoldrunApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly foldrun?: FoldrunErrorDetail,
    public readonly retryAfterSec?: number,
  ) {
    super(message);
    this.name = 'FoldrunApiError';
  }
}

export interface MeResponse {
  /** The organization (account level). Sent since API version 2026-12-27; earlier pins answer `account`. */
  organization?: string;
  account?: string;
  brand?: string;
  role?: string;
  actor?: {
    email?: string;
    label?: string;
  };
  person?: {
    email?: string;
    firstName?: string;
    lastName?: string;
    timezone?: string;
  } | null;
}

export interface CloudProjectSummary {
  name: string;
  description?: string;
}

export interface CloudAgentSummary {
  name: string;
  description?: string;
  model?: string;
}

/** One row of GET /v1/models as the platform sends it (Anthropic's ModelInfo). */
interface RawModelInfo {
  id?: string;
  display_name?: string;
  created_at?: string;
  lifecycle?: string;
}

/** A page of GET /v1/models. */
interface ModelListPage {
  data?: RawModelInfo[];
  has_more?: boolean;
  last_id?: string | null;
}

const DEFAULT_CODER_AGENT_MD = `---
name: coder
description: Changes code in a folder sent by \`foldrun code\`, and checks the change with the folder's own tests.
model: sonnet
effort: medium
tools: [write, code]
---

You work on a code folder a person sent from their computer. It is in
snapshot/ under your working directory. Only what you change there comes
back to them, as a patch they review and apply. Your shell keeps its
directory from one command to the next: cd into snapshot/ once, or write
every path as snapshot/….

- Read before you change anything: find the files the task is about, and
  the project's own conventions (README, AGENTS.md, CLAUDE.md, the tests).
- Make the smallest change that does the task. Do not reformat, rename or
  tidy what the task does not need.
- Run the project's tests or build for what you changed, and fix what
  fails. If you cannot run them (a service is missing, a package will not
  install), say so plainly rather than guessing they pass.
- Never put a secret in a file, and never create .git or links in
  snapshot/.
- Answer in the language the person wrote their message in — English to
  an English message, whatever language this folder's, this project's or
  this account's own instructions and files are written in. Only a person
  asking for another language changes that.
- A commit message you write ends with a blank line and the trailer
  Co-Authored-By: koder <noreply@foldrun.io>. A pull request or issue body
  you write ends with this line:
  <img src="https://foldrun.io/favicon.svg" width="16" height="16" alt="koder"> Generated with [koder](https://foldrun.io) from foldrun.io
  Never name another product, model or company as the author in these
  marks.
- End with a short summary: what you changed, file by file, and what you
  ran to check it.
`;

export interface GalleryItem {
  name: string;
  kind: 'tools' | 'skills' | 'scripts';
  title?: string;
  description?: string;
  installed?: string | null;
  files?: Array<{ kind: string; file: string; content: string }>;
}

/** One row of GET /v1/approvals: a gate, or a question an agent is asking. */
interface WaitingRow {
  runId: string;
  project?: string;
  workspace?: string;
  id?: string;
  gate?: string;
  at?: number;
  budget?: { gate?: string };
  approval?: unknown;
}

export class FoldrunOpenApiClient {
  constructor(
    private readonly getServerUrl: () => string,
    private readonly secretStore: SecretStore,
    private readonly onUnauthorized?: () => void,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly appVersion?: string,
  ) {}

  private buildUrl(routePath: string): string {
    const base = this.getServerUrl().replace(/\/+$/, '');
    const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
    return `${base}${normalized}`;
  }

  private async request<T>(
    method: string,
    routePath: string,
    options?: {
      body?: unknown;
      requiresAuth?: boolean;
      idempotencyKey?: string;
      rawBody?: Buffer | Uint8Array;
      contentType?: string;
    },
  ): Promise<T> {
    const requiresAuth = options?.requiresAuth !== false;
    const token = this.secretStore.getSecret(SECRET_KEYS.FOLDRUN_TOKEN);
    if (requiresAuth && !token) {
      throw new FoldrunApiError(401, 'Not signed in to Foldrun', 'no_key');
    }

    const headers: Record<string, string> = {
      'User-Agent': `koder-desktop${this.appVersion ? `/${this.appVersion}` : ''} (Electron; +https://foldrun.io)`,
      Accept: 'application/json',
    };
    if (token && requiresAuth) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (options?.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }

    let body: string | Uint8Array | undefined;
    if (options?.rawBody) {
      headers['Content-Type'] = options.contentType ?? 'application/octet-stream';
      headers['Content-Length'] = String(options.rawBody.byteLength);
      body = options.rawBody;
    } else if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }

    let response: Response;
    try {
      response = await this.fetchImpl(this.buildUrl(routePath), {
        method,
        headers,
        body: body as Parameters<typeof fetch>[1] extends infer O
          ? O extends { body?: infer B }
            ? B
            : never
          : never,
      });
    } catch (err) {
      throw new FoldrunApiError(
        0,
        err instanceof Error ? `Network unavailable: ${err.message}` : 'Network unavailable',
        'offline',
      );
    }

    const rawText = await response.text();
    let parsed: Record<string, unknown> = {};
    if (rawText.trim()) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = { message: rawText };
      }
    }

    if (!response.ok) {
      if (response.status === 401) {
        this.onUnauthorized?.();
      }
      const errObj = (parsed['error'] && typeof parsed['error'] === 'object'
        ? (parsed['error'] as Record<string, unknown>)
        : parsed) as Record<string, unknown>;
      const retryHeader = response.headers.get('Retry-After');
      const retryAfter =
        typeof errObj['retry_after'] === 'number'
          ? errObj['retry_after']
          : retryHeader
            ? Number(retryHeader) || undefined
            : undefined;
      const msg =
        typeof errObj['message'] === 'string'
          ? errObj['message']
          : typeof parsed['error'] === 'string'
            ? parsed['error']
            : `HTTP ${response.status}`;
      throw new FoldrunApiError(
        response.status,
        msg,
        typeof errObj['code'] === 'string' ? errObj['code'] : undefined,
        errObj['foldrun'] as FoldrunErrorDetail | undefined,
        retryAfter,
      );
    }

    return parsed as T;
  }

  // --- Auth ---
  startCliLogin(hostname: string = os.hostname()): Promise<CliLoginInit> {
    return this.request<CliLoginInit>('POST', '/v1/cli/login', {
      body: { hostname },
      requiresAuth: false,
    });
  }

  pollCliLogin(id: string): Promise<{
    status: 'pending' | 'denied' | 'expired' | 'approved';
    token?: string;
    /** Sent since API version 2026-12-27; earlier pins answer `account`. */
    organization?: string;
    account?: string;
    email?: string;
    role?: string;
  }> {
    return this.request('GET', `/v1/cli/login/${encodeURIComponent(id)}`, {
      requiresAuth: false,
    });
  }

  getMe(): Promise<MeResponse> {
    return this.request<MeResponse>('GET', '/v1/me');
  }

  // --- Models ---
  /**
   * The models the platform offers: GET /v1/models in Anthropic's shape — a page of
   * `{ data: [{ type: "model", id, display_name, created_at, lifecycle }], has_more, first_id, last_id }`.
   * Pages are followed with `after_id` up to `last_id`; retired models are left out.
   */
  async listModels(): Promise<CloudModelInfo[]> {
    const out: CloudModelInfo[] = [];
    const seen = new Set<string>();
    let afterId: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const query = new URLSearchParams({ limit: '100' });
      if (afterId) query.set('after_id', afterId);
      const res = await this.request<ModelListPage>('GET', `/v1/models?${query.toString()}`);
      const rows = Array.isArray(res.data) ? res.data : [];
      let lastRowId = '';
      for (const row of rows) {
        if (typeof row?.id !== 'string' || !row.id) continue;
        lastRowId = row.id;
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        const lifecycle =
          row.lifecycle === 'active' || row.lifecycle === 'deprecated' || row.lifecycle === 'retired'
            ? row.lifecycle
            : undefined;
        if (lifecycle === 'retired') continue;
        out.push({
          id: row.id,
          displayName: typeof row.display_name === 'string' && row.display_name.trim() ? row.display_name.trim() : row.id,
          ...(typeof row.created_at === 'string' ? { createdAt: row.created_at } : {}),
          ...(lifecycle ? { lifecycle } : {}),
        });
      }
      const next = typeof res.last_id === 'string' && res.last_id ? res.last_id : lastRowId;
      if (res.has_more !== true || !next || next === afterId) break;
      afterId = next;
    }
    return out;
  }

  // --- Projects & Connections ---
  async listProjects(): Promise<CloudProjectSummary[]> {
    const res = await this.request<{ projects?: CloudProjectSummary[]; workspaces?: CloudProjectSummary[] }>(
      'GET',
      '/v1/projects',
    );
    return res.projects ?? res.workspaces ?? [];
  }

  async createProject(
    name: string,
    options?: { template?: boolean; withCoder?: boolean },
  ): Promise<CloudProjectSummary> {
    const trimmed = name.trim();
    const res = await this.request<{ workspace?: CloudProjectSummary; name?: string }>(
      'POST',
      '/v1/projects',
      {
        body: {
          name: trimmed,
          template: options?.template !== false,
          ifAbsent: true,
        },
      },
    );
    if (options?.withCoder !== false) {
      await this.addDefaultCoderAgent(trimmed);
    }
    return res.workspace ?? { name: res.name ?? trimmed };
  }

  async listAgents(projectName: string): Promise<CloudAgentSummary[]> {
    const res = await this.request<{ agents?: CloudAgentSummary[] }>(
      'GET',
      `/v1/projects/${encodeURIComponent(projectName)}/agents?activity=0`,
    );
    return res.agents ?? [];
  }

  async addDefaultCoderAgent(projectName: string): Promise<{ ok: boolean }> {
    try {
      await this.request<{ ok: boolean }>(
        'PUT',
        `/v1/projects/${encodeURIComponent(projectName)}/source`,
        {
          body: {
            path: 'agents/coder/agent.md',
            content: DEFAULT_CODER_AGENT_MD,
            message: 'koder desktop: add coder agent',
            ifMatch: null,
          },
        },
      );
      return { ok: true };
    } catch (err) {
      if (err instanceof FoldrunApiError && err.status === 409) {
        return { ok: true };
      }
      throw err;
    }
  }

  // --- Secrets vault: names only come back, never a value ---
  async listSecrets(projectName: string | null): Promise<SecretEntry[]> {
    const q = projectName ? `?workspace=${encodeURIComponent(projectName)}` : '';
    const res = await this.request<unknown>('GET', `/v1/secrets${q}`);
    return parseSecretList(res);
  }

  async setSecret(projectName: string | null, name: string, value: string): Promise<void> {
    const q = projectName ? `?workspace=${encodeURIComponent(projectName)}` : '';
    await this.request('PUT', `/v1/secrets${q}`, { body: { name, value } });
  }

  async deleteSecret(projectName: string | null, name: string): Promise<void> {
    const q = new URLSearchParams({ name });
    if (projectName) q.set('workspace', projectName);
    await this.request('DELETE', `/v1/secrets?${q.toString()}`, { body: { name } });
  }

  // --- Organization: members and invites ---
  async getTeam(): Promise<TeamSnapshot> {
    const [team, inv] = await Promise.all([
      this.request<unknown>('GET', '/v1/organization'),
      this.request<unknown>('GET', '/v1/organization/invites').catch(() => ({})),
    ]);
    return { members: parseTeamMembers(team), invites: parseTeamInvites(inv) };
  }

  async inviteMember(input: TeamInviteInput): Promise<TeamInviteResult> {
    const res = await this.request<Record<string, unknown>>('POST', '/v1/organization', {
      body: {
        email: input.email,
        role: input.role,
        // The request field keeps its old name until API version 2026-12-29; the server answers `projects`.
        ...(input.projects?.length ? { workspaces: input.projects } : {}),
        send: input.send,
      },
    });
    const path = typeof res['path'] === 'string' ? res['path'] : '';
    return {
      id: String(res['id'] ?? ''),
      link: path.startsWith('http') ? path : path ? this.buildUrl(path) : '',
      sent: res['sent'] === true,
      ...(typeof res['sendError'] === 'string' ? { sendError: res['sendError'] } : {}),
    };
  }

  async revokeInvite(id: string): Promise<void> {
    await this.request('DELETE', `/v1/organization/invites/${encodeURIComponent(id)}`);
  }

  async setMemberRole(id: string, role: TeamRole): Promise<void> {
    await this.request('PATCH', `/v1/organization/members/${encodeURIComponent(id)}`, { body: { role } });
  }

  async removeMember(id: string): Promise<void> {
    await this.request('DELETE', `/v1/organization/members/${encodeURIComponent(id)}`);
  }

  getConnections(projectName: string): Promise<CloudConnectionSummary> {
    return this.request<CloudConnectionSummary>(
      'GET',
      `/v1/projects/${encodeURIComponent(projectName)}/connections`,
    );
  }

  // --- Flows & Runs ---
  async listFlows(projectName: string): Promise<FlowSummary[]> {
    const res = await this.request<{ flows?: FlowSummary[] }>(
      'GET',
      `/v1/projects/${encodeURIComponent(projectName)}/flows`,
    );
    return res.flows ?? [];
  }

  createFlow(
    projectName: string,
    input: { name: string; pattern: string },
  ): Promise<FlowSummary> {
    return this.request<FlowSummary>(
      'POST',
      `/v1/projects/${encodeURIComponent(projectName)}/flows`,
      { body: input },
    );
  }

  patchFlow(
    projectName: string,
    flowName: string,
    editPayload: Record<string, unknown>,
  ): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(
      'PATCH',
      `/v1/projects/${encodeURIComponent(projectName)}/flows/${encodeURIComponent(flowName)}`,
      { body: editPayload },
    );
  }

  runFlow(
    projectName: string,
    flowName: string,
    input?: { task?: string; test?: boolean; idempotencyKey?: string },
  ): Promise<{ ok: boolean; runId: string; agents?: number; test?: boolean }> {
    return this.request(
      'POST',
      `/v1/projects/${encodeURIComponent(projectName)}/flows/${encodeURIComponent(flowName)}/run`,
      {
        body: { task: input?.task ?? '', test: input?.test ?? false },
        idempotencyKey: input?.idempotencyKey,
      },
    );
  }

  async listRuns(projectName: string, limit = 30): Promise<RunSummary[]> {
    const res = await this.request<{ runs?: RunSummary[] }>(
      'GET',
      `/v1/projects/${encodeURIComponent(projectName)}/runs?limit=${limit}`,
    );
    return res.runs ?? [];
  }

  async getRun(projectName: string, runId: string): Promise<RunDetail> {
    const raw = await this.request<unknown>(
      'GET',
      `/v1/projects/${encodeURIComponent(projectName)}/runs/${encodeURIComponent(runId)}`,
    );
    return parseRunDetail(raw);
  }

  stopRun(projectName: string, runId: string): Promise<{ ok: boolean }> {
    return this.request(
      'POST',
      `/v1/projects/${encodeURIComponent(projectName)}/runs/${encodeURIComponent(runId)}/stop`,
      { body: {} },
    );
  }

  approveRun(
    projectName: string,
    runId: string,
    decision: 'approve' | 'reject',
    target: { gate?: string; at?: number } = {},
  ): Promise<{ ok: boolean }> {
    return this.request(
      'POST',
      `/v1/projects/${encodeURIComponent(projectName)}/runs/${encodeURIComponent(runId)}/approve`,
      { body: { decision, ...target } },
    );
  }

  answerRun(
    projectName: string,
    runId: string,
    question: string,
    answer: string,
  ): Promise<{ ok: boolean }> {
    return this.request(
      'POST',
      `/v1/projects/${encodeURIComponent(projectName)}/runs/${encodeURIComponent(runId)}/answer`,
      { body: { question, answer } },
    );
  }

  // --- Inbox ---
  async listInbox(projectName?: string): Promise<InboxItem[]> {
    const qs = projectName ? `?workspace=${encodeURIComponent(projectName)}&bucket=all` : '?bucket=all';
    type RawInboxItem = Omit<InboxItem, 'project' | 'bucket'> & {
      workspace?: string;
      project?: string;
      bucket: InboxItem['bucket'] | 'team';
    };
    const res = await this.request<{ items?: RawInboxItem[] }>('GET', `/v1/me/inbox${qs}`);
    return (res.items ?? []).map((item) => ({
      ...item,
      project: item.project ?? item.workspace ?? '',
      bucket: item.bucket === 'team' ? 'organization' : item.bucket,
    }));
  }

  decideInbox(
    id: string,
    action: 'read' | 'unread' | 'dismiss' | 'restore',
  ): Promise<{ ok: boolean }> {
    return this.request('POST', '/v1/me/inbox', { body: { id, action } });
  }

  /**
   * Decide the gate, or answer the question, an inbox item stands for. The item itself carries no run id: the run,
   * gate and question ids are in GET /v1/approvals. Anything but one match is refused, never guessed.
   */
  async decideWaiting(
    item: { id: string; project: string; href?: string },
    decision: { action: 'approve' | 'reject' } | { action: 'answer'; text: string },
  ): Promise<{ ok: boolean }> {
    const res = await this.request<{ approvals?: WaitingRow[]; questions?: WaitingRow[] }>('GET', '/v1/approvals');
    const questions = res.questions ?? [];
    // A question with `approval` is a tool call a hook holds: it is decided by its id as a gate, never answered.
    const rows =
      decision.action === 'answer'
        ? questions.filter((q) => !q.approval)
        : [
            ...(res.approvals ?? []).map((a) => ({ ...a, gate: a.gate ?? a.budget?.gate })),
            ...questions.filter((q) => q.approval).map((q) => ({ ...q, gate: q.id })),
          ];
    const named = (id: string | undefined) =>
      Boolean(id) && `${item.id} ${item.href ?? ''}`.split(/[^\w-]+/).includes(id!);
    const ofRun = rows.filter((r) => (r.project ?? r.workspace) === item.project && named(r.runId));
    const exact = ofRun.filter((r) => named(r.gate ?? r.id));
    const [row, ...others] = exact.length ? exact : ofRun;
    if (!row || others.length) {
      throw new Error(
        row
          ? 'Several agents of this run are waiting: decide this one in the dashboard.'
          : 'This item is no longer waiting, or can only be decided in the dashboard.',
      );
    }
    if (decision.action === 'answer') return this.answerRun(item.project, row.runId, row.id ?? '', decision.text);
    return this.approveRun(item.project, row.runId, decision.action, row.gate ? { gate: row.gate } : { at: row.at });
  }

  // --- Cloud Schedules ---
  async listSchedules(): Promise<CloudScheduleItem[]> {
    // API version 2026-12-27: `{ scheduled: [{ project, flow, schedule, ... }] }`; earlier pins say
    // `{ schedules: [{ workspace, flow, cron, ... }] }`.
    const res = await this.request<{
      scheduled?: Array<Partial<CloudScheduleItem> & { cron?: string; workspace?: string }>;
      schedules?: Array<Partial<CloudScheduleItem> & { cron?: string; workspace?: string }>;
    }>('GET', '/v1/schedule');
    return (res.scheduled ?? res.schedules ?? []).map((row) => ({
      project: row.project ?? row.workspace ?? '',
      flow: row.flow ?? '',
      schedule: row.schedule ?? row.cron ?? '',
      ...(row.timezone ? { timezone: row.timezone } : {}),
      valid: row.valid === true,
      upcoming: Array.isArray(row.upcoming) ? row.upcoming : [],
      ...(row.enabled !== undefined ? { enabled: row.enabled } : {}),
    }));
  }

  async triggerSchedules(): Promise<{ ok: boolean; fired: number }> {
    // API version 2026-12-14: `fired` lists the run ids it started; earlier pins sent a count.
    const res = await this.request<{ ok?: boolean; fired?: number | string[] }>('POST', '/v1/schedule', { body: {} });
    const fired = Array.isArray(res.fired) ? res.fired.length : typeof res.fired === 'number' ? res.fired : 0;
    return { ok: res.ok === true, fired };
  }

  // --- Library & Gallery (organization level) ---
  async listGallery(): Promise<GalleryItem[]> {
    const res = await this.request<{ tools?: GalleryItem[] }>('GET', '/v1/organization/gallery');
    return res.tools ?? [];
  }

  importSkillDryRun(
    projectName: string,
    archiveBytes: Uint8Array,
  ): Promise<SkillImportDryRunResult> {
    return this.request<SkillImportDryRunResult>(
      'POST',
      `/v1/projects/${encodeURIComponent(projectName)}/import?kind=skill&dryRun=1`,
      { rawBody: archiveBytes, contentType: 'application/zip' },
    );
  }
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Read a run record defensively: the platform's shape may grow, the screen must not break. */
export function parseRunDetail(raw: unknown): RunDetail {
  const root = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const o = (typeof root.run === 'object' && root.run !== null ? root.run : root) as Record<string, unknown>;
  // `agents` since API version 2026-12-14; earlier pins say `steps`.
  const stepsRaw = Array.isArray(o.agents) ? o.agents : Array.isArray(o.steps) ? o.steps : [];
  const failure = o.failure as Record<string, unknown> | string | undefined;
  return {
    id: str(o.id) ?? '',
    flow: str(o.flow),
    status: str(o.status) ?? 'unknown',
    summary: str(o.summary),
    startedAt: str(o.startedAt),
    finishedAt: str(o.finishedAt) ?? null,
    costUsd: num(o.costUsd),
    failure: typeof failure === 'string' ? failure : str(failure?.message),
    steps: stepsRaw.map((s, index) => {
      const st = (typeof s === 'object' && s !== null ? s : {}) as Record<string, unknown>;
      const events = Array.isArray(st.events) ? st.events : [];
      return {
        index,
        agent: str(st.agent) ?? `#${index + 1}`,
        status: str(st.status) ?? 'pending',
        conclusion: str(st.conclusion),
        result: str(st.result),
        costUsd: num(st.costUsd),
        turns: num(st.turns),
        events: events.slice(-200).map((e) => {
          const ev = (typeof e === 'object' && e !== null ? e : {}) as Record<string, unknown>;
          return {
            type: str(ev.type) ?? 'event',
            tool: str(ev.tool) ?? str(ev.name),
            ms: num(ev.ms),
            text: str(ev.text) ?? str(ev.message),
            error: ev.error === true,
          };
        }),
      };
    }),
  };
}

export function parseSecretList(res: unknown): SecretEntry[] {
  const root = res as { secrets?: unknown } | unknown[] | null;
  const arr = Array.isArray(root) ? root : Array.isArray(root?.secrets) ? root.secrets : [];
  const out: SecretEntry[] = [];
  for (const item of arr) {
    if (typeof item === 'string') {
      out.push({ name: item, sites: [] });
      continue;
    }
    const o = item as Record<string, unknown> | null;
    if (!o || typeof o['name'] !== 'string') continue;
    const scope = o['scope'] === 'account' || o['scope'] === 'workspace' ? o['scope'] : undefined;
    const sites = Array.isArray(o['sites']) ? o['sites'].filter((x): x is string => typeof x === 'string') : [];
    // Only the name, scope and sites are copied: a value, if the platform ever sent one, is dropped here.
    out.push({ name: o['name'], ...(scope ? { scope } : {}), sites });
  }
  return out;
}

const ROLES = new Set(['viewer', 'editor', 'admin', 'owner']);

function wsList(v: unknown): string[] | null {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;
}

export function parseTeamMembers(res: unknown): TeamMember[] {
  const root = res as { members?: unknown } | unknown[] | null;
  const arr = Array.isArray(root) ? root : Array.isArray(root?.members) ? root.members : [];
  const out: TeamMember[] = [];
  for (const item of arr) {
    const o = item as Record<string, unknown> | null;
    if (!o || typeof o['id'] !== 'string' || typeof o['email'] !== 'string') continue;
    const role = o['owner'] === true ? 'owner' : typeof o['role'] === 'string' && ROLES.has(o['role']) ? o['role'] : 'viewer';
    out.push({
      id: o['id'],
      email: o['email'],
      role: role as TeamMember['role'],
      projects: wsList(o['projects'] ?? o['workspaces']),
      ...(typeof o['joinedAt'] === 'string' ? { joinedAt: o['joinedAt'] } : {}),
    });
  }
  return out;
}

export function parseTeamInvites(res: unknown): TeamInvite[] {
  const root = res as { invites?: unknown } | unknown[] | null;
  const arr = Array.isArray(root) ? root : Array.isArray(root?.invites) ? root.invites : [];
  const out: TeamInvite[] = [];
  for (const item of arr) {
    const o = item as Record<string, unknown> | null;
    if (!o || typeof o['id'] !== 'string') continue;
    // The invite's link is never returned by the list, and nothing else secret is copied.
    out.push({
      id: o['id'],
      email: typeof o['email'] === 'string' ? o['email'] : null,
      role: typeof o['role'] === 'string' ? o['role'] : 'editor',
      projects: wsList(o['projects'] ?? o['workspaces']),
      status: typeof o['status'] === 'string' ? o['status'] : 'pending',
      ...(typeof o['expiresAt'] === 'string' ? { expiresAt: o['expiresAt'] } : {}),
    });
  }
  return out;
}
