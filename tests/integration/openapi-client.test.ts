import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FoldrunApiError, FoldrunOpenApiClient } from '../../src/main/cloud/openapi-client';
import { SECRET_KEYS, SecretStore } from '../../src/main/security/secret-store';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function createMockFetch() {
  let lastAuthHeader = '';
  let trigger401 = false;

  const mockFetch: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    const parsed = new URL(urlStr);
    const route = parsed.pathname;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = (init?.headers ?? {}) as Record<string, string>;
    lastAuthHeader = headers['Authorization'] ?? headers['authorization'] ?? '';

    if (trigger401) {
      return new Response(
        JSON.stringify({
          type: 'error',
          error: {
            type: 'authentication_error',
            message: 'Sign in again: API key revoked',
            code: 'key_revoked',
            foldrun: {
              code: 'key_revoked',
              fix: 'Sign in again',
              command: 'foldrun login',
              command_kind: 'repair',
            },
          },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const json = (payload: unknown, status = 200) =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });

    if (method === 'POST' && route === '/v1/cli/login') {
      return json({
        id: 'login_1',
        code: 'ABCD-1234',
        verifyUrl: 'https://foldrun.io/cli/authorize?code=ABCD-1234',
        expiresAt: '2026-12-18T02:00:00Z',
        interval: 2,
      });
    }

    if (method === 'GET' && route === '/v1/me') {
      return json({
        organization: 'acme-team',
        role: 'admin',
        person: { email: 'dev@acme.test' },
      });
    }

    if (method === 'GET' && route === '/v1/projects') {
      return json({ projects: [{ name: 'demo', description: 'Demo project' }] });
    }

    if (method === 'POST' && route === '/v1/projects') {
      return json({ ok: true, name: 'new-ws', agents: 1, flows: 0, organization: 'acme-team' });
    }

    if (method === 'GET' && route === '/v1/projects/demo/agents') {
      return json({ agents: [{ name: 'coder', model: 'sonnet' }] });
    }

    if (method === 'PUT' && (route === '/v1/projects/demo/source' || route === '/v1/projects/new-ws/source')) {
      return json({ ok: true, path: 'agents/coder/agent.md' });
    }

    if (method === 'GET' && route === '/v1/projects/demo/flows') {
      return json({
        flows: [
          {
            name: 'publish',
            pattern: 'pipeline',
            trigger: '0 9 * * 1-5',
            agents: [
              { at: 0, target: 'researcher', instruction: 'Gather notes' },
              { at: 1, target: 'writer', instruction: 'Draft post' },
            ],
          },
        ],
      });
    }

    if (method === 'POST' && route === '/v1/projects/demo/flows/publish/run') {
      return json({ ok: true, runId: 'run_99', agents: 2, test: false });
    }

    if (method === 'GET' && route === '/v1/me/inbox') {
      return json({
        items: [
          {
            id: 'inb_1',
            kind: 'approval',
            bucket: 'mine',
            project: 'demo',
            title: 'Approve deploy',
            detail: 'Ready to ship',
            at: '2026-12-18T01:00:00Z',
            read: false,
            dismissed: false,
          },
        ],
      });
    }

    if (method === 'POST' && route === '/v1/projects/demo/runs/run_99/approve') {
      return json({ ok: true });
    }

    if (method === 'GET' && route === '/v1/schedule') {
      return json({
        scheduled: [
          {
            project: 'demo',
            flow: 'publish',
            schedule: '0 9 * * 1-5',
            valid: true,
            upcoming: ['2026-12-18T09:00:00Z'],
          },
        ],
      });
    }

    return json({ error: { message: 'Not found' } }, 404);
  };

  return {
    mockFetch,
    getLastAuthHeader: () => lastAuthHeader,
    setTrigger401: (v: boolean) => {
      trigger401 = v;
    },
  };
}

describe('FoldrunOpenApiClient integration', () => {
  it('injects Bearer token from SecretStore, calls /v1/* routes, and handles 401 cleanly', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-api-'));
    tempDirs.push(dir);
    const store = new SecretStore(path.join(dir, 'sec.json'), {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    store.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'fr_test_token_123456');

    const mock = createMockFetch();
    const onUnauthorized = vi.fn();
    const client = new FoldrunOpenApiClient(
      () => 'https://api.foldrun.test',
      store,
      onUnauthorized,
      mock.mockFetch,
    );

    const loginInit = await client.startCliLogin('macbook');
    expect(loginInit.code).toBe('ABCD-1234');

    const me = await client.getMe();
    expect(me.organization).toBe('acme-team');
    expect(mock.getLastAuthHeader()).toBe('Bearer fr_test_token_123456');

    const projects = await client.listProjects();
    expect(projects.map((p) => p.name)).toEqual(['demo']);

    const flows = await client.listFlows('demo');
    expect(flows).toHaveLength(1);
    expect(flows[0].agents).toHaveLength(2);

    const runRes = await client.runFlow('demo', 'publish', { task: 'Ship release' });
    expect(runRes.runId).toBe('run_99');

    const inbox = await client.listInbox();
    expect(inbox[0].id).toBe('inb_1');
    expect(inbox[0].project).toBe('demo');
    await expect(client.approveRun('demo', 'run_99', 'approve')).resolves.toEqual({ ok: true });

    const schedules = await client.listSchedules();
    expect(schedules[0].flow).toBe('publish');
    expect(schedules[0].project).toBe('demo');
    expect(schedules[0].schedule).toBe('0 9 * * 1-5');

    const agents = await client.listAgents('demo');
    expect(agents[0].name).toBe('coder');
    await expect(client.addDefaultCoderAgent('demo')).resolves.toEqual({ ok: true });
    await expect(client.createProject('new-ws', { withCoder: true })).resolves.toMatchObject({
      name: 'new-ws',
    });

    mock.setTrigger401(true);
    try {
      await client.getMe();
      throw new Error('Expected 401');
    } catch (err) {
      expect(err).toBeInstanceOf(FoldrunApiError);
      const apiErr = err as FoldrunApiError;
      expect(apiErr.status).toBe(401);
      expect(apiErr.foldrun?.command).toBe('foldrun login');
    }
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('reads GET /v1/models in pages, keeps active and deprecated models and drops retired ones', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-api-'));
    tempDirs.push(dir);
    const store = new SecretStore(path.join(dir, 'sec.json'), {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    store.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'fr_test_token_123456');

    const pages: Record<string, unknown> = {
      '': {
        data: [
          {
            type: 'model',
            id: 'claude-opus-5-6',
            display_name: 'Claude Opus 5.6',
            created_at: '2026-01-01T00:00:00Z',
            lifecycle: 'active',
          },
          { type: 'model', id: 'claude-opus-3', display_name: 'Claude Opus 3', lifecycle: 'retired' },
        ],
        has_more: true,
        first_id: 'claude-opus-5-6',
        last_id: 'claude-opus-3',
      },
      'claude-opus-3': {
        data: [{ type: 'model', id: 'claude-sonnet-5-6', display_name: '  ', lifecycle: 'deprecated' }],
        has_more: false,
        first_id: 'claude-sonnet-5-6',
        last_id: 'claude-sonnet-5-6',
      },
    };
    const asked: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = new URL(typeof input === 'string' ? input : input.toString());
      asked.push(url.pathname + url.search);
      const after = url.searchParams.get('after_id') ?? '';
      return new Response(JSON.stringify(pages[after] ?? { data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const client = new FoldrunOpenApiClient(() => 'https://api.foldrun.test', store, undefined, fetchImpl);

    const models = await client.listModels();
    expect(models).toEqual([
      {
        id: 'claude-opus-5-6',
        displayName: 'Claude Opus 5.6',
        createdAt: '2026-01-01T00:00:00Z',
        lifecycle: 'active',
      },
      { id: 'claude-sonnet-5-6', displayName: 'claude-sonnet-5-6', lifecycle: 'deprecated' },
    ]);
    expect(asked).toEqual(['/v1/models?limit=100', '/v1/models?limit=100&after_id=claude-opus-3']);
  });

  it('still reads the older response field names from keys pinned to an earlier API version', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-api-'));
    tempDirs.push(dir);
    const store = new SecretStore(path.join(dir, 'sec.json'), {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    store.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'fr_test_token_123456');

    const json = (payload: unknown) =>
      new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const fetchImpl: typeof fetch = async (input) => {
      const route = new URL(typeof input === 'string' ? input : input.toString()).pathname;
      if (route === '/v1/projects') return json({ projects: [{ name: 'legacy' }] });
      if (route === '/v1/me') return json({ account: 'old-account' });
      if (route === '/v1/me/inbox') {
        return json({
          items: [{ id: 'i1', kind: 'run', bucket: 'team', project: 'legacy', title: 't', detail: '', at: '', read: false, dismissed: false }],
        });
      }
      if (route === '/v1/schedule') {
        return json({ schedules: [{ project: 'legacy', flow: 'publish', cron: '0 9 * * *', valid: true, upcoming: [] }] });
      }
      if (route === '/v1/organization') {
        return json({ members: [{ id: 'u1', email: 'a@x.com', role: 'editor', projects: ['legacy'] }] });
      }
      return json({});
    };
    const client = new FoldrunOpenApiClient(() => 'https://api.foldrun.test', store, undefined, fetchImpl);

    expect((await client.getMe()).account).toBe('old-account');
    expect((await client.listProjects()).map((p) => p.name)).toEqual(['legacy']);

    const [item] = await client.listInbox();
    expect(item.project).toBe('legacy');
    expect(item.bucket).toBe('organization');

    const [schedule] = await client.listSchedules();
    expect([schedule.project, schedule.schedule]).toEqual(['legacy', '0 9 * * *']);

    const team = await client.getTeam();
    expect(team.members[0].projects).toEqual(['legacy']);
  });

  it('counts the run ids the scheduler tick answers', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-api-'));
    tempDirs.push(dir);
    const store = new SecretStore(path.join(dir, 'sec.json'), {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    store.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'fr_test_token_123456');

    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify({ ok: true, fired: ['run_1', 'run_2'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    const client = new FoldrunOpenApiClient(() => 'https://api.foldrun.test', store, undefined, fetchImpl);

    await expect(client.triggerSchedules()).resolves.toEqual({ ok: true, fired: 2 });
  });

  it('decides an inbox item only when exactly one waiting gate or question matches it', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-api-'));
    tempDirs.push(dir);
    const store = new SecretStore(path.join(dir, 'sec.json'), {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    store.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'fr_test_token_123456');
    const posts: Array<[string, unknown]> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const route = new URL(typeof input === 'string' ? input : input.toString()).pathname;
      if (init?.method === 'POST') posts.push([route, JSON.parse(String(init.body))]);
      const payload =
        route === '/v1/approvals'
          ? {
              approvals: [
                { project: 'demo', runId: 'run_9', at: 0, gate: 'sg-1' },
                { project: 'demo', runId: 'run_99', at: 1 },
                { project: 'demo', runId: 'run_two', at: 0, gate: 'sg-a' },
                { project: 'demo', runId: 'run_two', at: 1, gate: 'sg-b' },
              ],
              questions: [
                { project: 'demo', runId: 'run_q', id: 'q_1' },
                { project: 'demo', runId: 'run_q', id: 'q_held', approval: { tool: 'Bash' } },
              ],
            }
          : { ok: true };
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const client = new FoldrunOpenApiClient(() => 'https://api.foldrun.test', store, undefined, fetchImpl);
    const item = (run: string, id = 'x') => ({ id, project: 'demo', href: `/dashboard/projects/demo/runs/${run}#step-1` });

    await client.decideWaiting(item('run_9'), { action: 'reject' });
    await client.decideWaiting(item('run_99'), { action: 'approve' });
    await client.decideWaiting(item('run_two', 'approval:sg-b'), { action: 'approve' });
    await client.decideWaiting(item('run_q'), { action: 'answer', text: 'Yes' });
    await client.decideWaiting(item('run_q'), { action: 'reject' });
    const run = (id: string, verb: string) => `/v1/projects/demo/runs/${id}/${verb}`;
    expect(posts).toEqual([
      [run('run_9', 'approve'), { decision: 'reject', gate: 'sg-1' }],
      [run('run_99', 'approve'), { decision: 'approve', at: 1 }],
      [run('run_two', 'approve'), { decision: 'approve', gate: 'sg-b' }],
      [run('run_q', 'answer'), { question: 'q_1', answer: 'Yes' }],
      [run('run_q', 'approve'), { decision: 'reject', gate: 'q_held' }],
    ]);

    await expect(client.decideWaiting(item('run_two'), { action: 'approve' })).rejects.toThrow(/Several/);
    await expect(client.decideWaiting(item('gone'), { action: 'approve' })).rejects.toThrow(/no longer waiting/);
    expect(posts).toHaveLength(5);
  });
});
