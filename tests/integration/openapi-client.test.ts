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
        account: 'acme-team',
        role: 'admin',
        person: { email: 'dev@acme.test' },
      });
    }

    if (method === 'POST' && route === '/v1/workspaces') {
      return json({ workspace: { name: 'new-ws', description: 'Fresh project' } });
    }

    if (method === 'GET' && route === '/v1/workspaces/demo/agents') {
      return json({ agents: [{ name: 'coder', model: 'sonnet' }] });
    }

    if (method === 'PUT' && (route === '/v1/workspaces/demo/source' || route === '/v1/workspaces/new-ws/source')) {
      return json({ ok: true, path: 'agents/coder/agent.md' });
    }

    if (method === 'GET' && route === '/v1/workspaces/demo/flows') {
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

    if (method === 'POST' && route === '/v1/workspaces/demo/flows/publish/run') {
      return json({ ok: true, runId: 'run_99', agents: 2, test: false });
    }

    if (method === 'GET' && route === '/v1/me/inbox') {
      return json({
        items: [
          {
            id: 'inb_1',
            kind: 'approval',
            bucket: 'mine',
            workspace: 'demo',
            title: 'Approve deploy',
            detail: 'Ready to ship',
            at: '2026-12-18T01:00:00Z',
            read: false,
            dismissed: false,
            runId: 'run_99',
          },
        ],
      });
    }

    if (method === 'POST' && route === '/v1/workspaces/demo/runs/run_99/approve') {
      return json({ ok: true });
    }

    if (method === 'GET' && route === '/v1/schedule') {
      return json({
        schedules: [
          {
            workspace: 'demo',
            flow: 'publish',
            cron: '0 9 * * 1-5',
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
    expect(me.account).toBe('acme-team');
    expect(mock.getLastAuthHeader()).toBe('Bearer fr_test_token_123456');

    const flows = await client.listFlows('demo');
    expect(flows).toHaveLength(1);
    expect(flows[0].agents).toHaveLength(2);

    const runRes = await client.runFlow('demo', 'publish', { task: 'Ship release' });
    expect(runRes.runId).toBe('run_99');

    const inbox = await client.listInbox();
    expect(inbox[0].id).toBe('inb_1');
    await expect(client.approveRun('demo', 'run_99', 'approve')).resolves.toEqual({ ok: true });

    const schedules = await client.listSchedules();
    expect(schedules[0].flow).toBe('publish');

    const agents = await client.listAgents('demo');
    expect(agents[0].name).toBe('coder');
    await expect(client.addDefaultCoderAgent('demo')).resolves.toEqual({ ok: true });
    await expect(client.createWorkspace('new-ws', { withCoder: true })).resolves.toMatchObject({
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
});
