import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { PendingDiffBundle, RendererStreamPacket } from '../../src/shared/types';
import { openDatabase } from '../../src/main/db/database';
import { KoderRepositories } from '../../src/main/db/repositories';
import { ProcessTreeManager } from '../../src/main/koder/process-tree';
import { SessionManager } from '../../src/main/koder/session-manager';
import { SECRET_KEYS, SecretStore } from '../../src/main/security/secret-store';

const tempDirs: string[] = [];

afterEach(() => {
  delete process.env['KODER_CLI_PATH'];
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function createHarness() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-int-'));
  tempDirs.push(dir);
  const wsDir = path.join(dir, 'project با فاصله');
  fs.mkdirSync(wsDir, { recursive: true });
  fs.writeFileSync(path.join(wsDir, 'app.ts'), 'export const v = 1;\n', 'utf8');

  process.env['KODER_CLI_PATH'] = path.resolve(process.cwd(), 'tests/fixtures/mock-koder.mjs');

  const db = openDatabase(path.join(dir, 'test.sqlite'));
  const repos = new KoderRepositories(db);
  const secretStore = new SecretStore(path.join(dir, 'sec.enc.json'), {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from(s, 'utf8'),
    decryptString: (b) => b.toString('utf8'),
  });
  secretStore.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'secret_tok_integration_123456');

  const events: RendererStreamPacket[] = [];
  const diffs: PendingDiffBundle[] = [];
  let authRequiredCount = 0;

  const processTree = new ProcessTreeManager();
  const manager = new SessionManager(repos, secretStore, processTree, {
    onStreamEvent: (p) => events.push(p),
    onDiffReady: (d) => diffs.push(d),
    onAuthRequired: () => {
      authRequiredCount += 1;
    },
  });

  const ws = repos.createProject({ name: 'Integration WS', localPath: wsDir });
  return { dir, wsDir, db, repos, secretStore, processTree, manager, ws, events, diffs, getAuthCount: () => authRequiredCount };
}

async function waitFor(predicate: () => boolean, timeoutMs = 6000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error('Timed out waiting for condition');
}

describe('SessionManager integration with mock koder stream-json CLI', () => {
  it('streams code turn events, captures Ask-mode diff, and supports approve/reject', async () => {
    const h = createHarness();
    const session = h.repos.createSession({ projectId: h.ws.id, mode: 'code', title: 'Edit test' });

    await h.manager.sendMessage({
      sessionId: session.id,
      text: 'TRIGGER_EDIT:app.ts:export const v = 2;\\n',
    });

    await waitFor(() => h.diffs.length === 1);
    expect(h.events.some((e) => e.event.type === 'tool_call')).toBe(true);
    expect(h.events.some((e) => e.event.type === 'result' && e.event.status === 'completed')).toBe(true);
    expect(fs.readFileSync(path.join(h.wsDir, 'app.ts'), 'utf8')).toBe('export const v = 2;\n');

    h.manager.rejectDiff(session.id);
    expect(fs.readFileSync(path.join(h.wsDir, 'app.ts'), 'utf8')).toBe('export const v = 1;\n');
    expect(h.manager.getPendingDiff(session.id)).toBeNull();
    h.db.close();
  });

  it('redacts leaked secrets from stderr/outputs and triggers authRequired on 401', async () => {
    const h = createHarness();
    const s1 = h.repos.createSession({ projectId: h.ws.id, mode: 'chat', title: 'Secret leak check' });

    await h.manager.sendMessage({ sessionId: s1.id, text: 'TRIGGER_SECRET_LEAK' });
    await waitFor(() => h.events.some((e) => e.sessionId === s1.id && e.event.type === 'result'));

    const msgs = h.repos.listMessages(s1.id);
    const assistant = msgs.find((m) => m.role === 'assistant');
    expect(assistant?.content.text).not.toContain('secret_tok_integration_123456');
    expect(assistant?.content.text).toContain('[REDACTED]');

    const s2 = h.repos.createSession({ projectId: h.ws.id, mode: 'chat', title: '401 check' });
    await h.manager.sendMessage({ sessionId: s2.id, text: 'TRIGGER_401' });
    await waitFor(
      () =>
        h.getAuthCount() === 1 &&
        h.events.some((e) => e.sessionId === s2.id && e.event.type === 'result'),
    );
    await h.manager.shutdown();
    h.db.close();
  });

  it('marks session crashed on unexpected exit and recovers via resume', async () => {
    const h = createHarness();
    const session = h.repos.createSession({ projectId: h.ws.id, mode: 'chat', title: 'Crash test' });

    await h.manager.sendMessage({ sessionId: session.id, text: 'TRIGGER_CRASH' });
    await waitFor(() => h.events.some((e) => e.event.type === 'result' && e.event.is_error));

    const crashedSession = h.repos.getSession(session.id)!;
    expect(crashedSession.crashed).toBe(true);
    expect(crashedSession.koderContextId).toBeTruthy();

    const resumed = h.manager.resumeSession(session.id);
    expect(resumed.crashed).toBe(false);
    h.db.close();
  });

  it('adds koder\'s stderr to a failed turn, so the reason is shown and not only "its lines on stderr say why"', async () => {
    const h = createHarness();
    const session = h.repos.createSession({ projectId: h.ws.id, mode: 'chat', title: 'Stderr test' });
    await h.manager.sendMessage({ sessionId: session.id, text: 'TRIGGER_FAIL_STDERR' });
    await waitFor(() => h.events.some((e) => e.event.type === 'result'));
    const results = h.events.filter((e) => e.event.type === 'result');
    expect(results).toHaveLength(1);
    const error = (results[0]!.event as { error?: string }).error ?? '';
    expect(error).toContain('did not finish');
    expect(error).toContain('model: no credential for local runs');
    const saved = h.repos.listMessages(session.id).at(-1)!;
    expect(saved.content.error).toContain('model: no credential for local runs');
    h.db.close();
  });

  it('adds the plain "✗" and "why:" lines koder prints on stdout to a failed turn', async () => {
    const h = createHarness();
    const session = h.repos.createSession({ projectId: h.ws.id, mode: 'chat', title: 'Stdout why' });
    await h.manager.sendMessage({ sessionId: session.id, text: 'TRIGGER_FAIL_STDOUT_WHY' });
    await waitFor(() => h.events.some((e) => e.event.type === 'result'));
    const error = (h.events.find((e) => e.event.type === 'result')!.event as { error?: string }).error ?? '';
    expect(error).toContain('Your credit balance is too low');
    expect(error).toContain('why: the model call was refused');
    h.db.close();
  });

  it('terminates full process tree on cancelTurn with zero orphan processes', async () => {
    const h = createHarness();
    const session = h.repos.createSession({ projectId: h.ws.id, mode: 'chat', title: 'Slow test' });

    await h.manager.sendMessage({ sessionId: session.id, text: 'TRIGGER_SLOW' });
    await waitFor(() => h.events.some((e) => e.event.type === 'message'));

    expect(h.processTree.hasActive()).toBe(true);
    await h.manager.cancelTurn(session.id);
    expect(h.processTree.hasActive()).toBe(false);
    await h.manager.shutdown();
    h.db.close();
  });

  it('starts one koder for two quick sends, and refuses Approve and Reject while a turn runs', async () => {
    const h = createHarness();
    const session = h.repos.createSession({ projectId: h.ws.id, mode: 'code', title: 'Twice' });
    const sends = await Promise.allSettled([
      h.manager.sendMessage({ sessionId: session.id, text: 'TRIGGER_SLOW' }),
      h.manager.sendMessage({ sessionId: session.id, text: 'TRIGGER_SLOW' }),
    ]);
    expect(sends.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect(h.processTree.listActivePids()).toHaveLength(1);
    expect(() => h.manager.approveDiff(session.id)).toThrow(/turn is running/);
    expect(() => h.manager.rejectDiff(session.id)).toThrow(/turn is running/);
    await h.manager.cancelTurn(session.id);
    h.db.close();
  });
});

describe('ProcessTreeManager.spawnDetachedGroup', () => {
  const run = async (command: string, args: string[]) => {
    const child = new ProcessTreeManager().spawnDetachedGroup(command, args, {
      cwd: os.tmpdir(),
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    });
    let out = '';
    let err = '';
    child.stdout?.on('data', (d: string) => (out += d));
    child.stderr?.on('data', (d: string) => (err += d));
    const code = await new Promise<number | null>((resolve) => child.once('close', resolve));
    return { code, out, err };
  };

  it('ends as a failed run when the command does not exist', async () => {
    const r = await run('koder-that-is-not-installed', []);
    expect(r.code).not.toBe(0);
    expect(r.err).toContain('Could not run koder-that-is-not-installed');
  });

  it('keeps a Persian character whole when it is split across two chunks', async () => {
    const script = "const b=Buffer.from('سلام');process.stdout.write(b.subarray(0,3));setTimeout(()=>process.stdout.write(b.subarray(3)),150)";
    expect((await run(process.execPath, ['-e', script])).out).toBe('سلام');
  });
});
