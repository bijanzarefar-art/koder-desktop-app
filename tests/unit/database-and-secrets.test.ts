import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/main/db/database';
import { KoderRepositories } from '../../src/main/db/repositories';
import { redactSecrets, SECRET_KEYS, SecretStore } from '../../src/main/security/secret-store';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('SQLite persistence & SecretStore', () => {
  it('persists workspaces, sessions, messages, schedules, and runs cleanly', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-db-'));
    tempDirs.push(dir);
    const db = openDatabase(path.join(dir, 'app.sqlite'));
    const repos = new KoderRepositories(db);

    const ws = repos.createWorkspace({
      name: 'پروژه تست',
      localPath: path.join(dir, 'پروژه فارسی با فاصله'),
    });
    expect(ws.defaultMode).toBe('local');
    expect(ws.permissionPolicy).toBe('ask');

    const session = repos.createSession({
      workspaceId: ws.id,
      mode: 'code',
      title: 'Fix RTL layout',
    });
    repos.addMessage({
      sessionId: session.id,
      role: 'user',
      content: { text: 'سلام' },
    });
    const hits = repos.searchSessions('سلام');
    expect(hits.map((s) => s.id)).toContain(session.id);

    const sched = repos.createLocalSchedule({
      name: 'Nightly check',
      workspaceId: ws.id,
      prompt: 'Run tests',
      cronExpr: '0 2 * * *',
    });
    expect(sched.missedPolicy).toBe('skip');
    expect(sched.permissionPolicy).toBe('ask');

    const run = repos.createScheduleRun({ scheduleId: sched.id, status: 'running' });
    const finished = repos.finishScheduleRun(run.id, {
      status: 'completed',
      summary: 'All passed',
    });
    expect(finished.status).toBe('completed');
    db.close();
  });

  it('encrypts secrets via safeStorage adapter and never leaves plaintext on disk', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-sec-'));
    tempDirs.push(dir);
    const secretFile = path.join(dir, 'secrets.enc.json');
    const mockAdapter = {
      isEncryptionAvailable: () => true,
      encryptString: (plain: string) => Buffer.from(Buffer.from(plain, 'utf8').toString('hex'), 'utf8'),
      decryptString: (buf: Buffer) => Buffer.from(buf.toString('utf8'), 'hex').toString('utf8'),
    };

    const store = new SecretStore(secretFile, mockAdapter);
    const rawToken = 'fr_live_super_secret_token_987654';
    store.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, rawToken);

    const rawDisk = fs.readFileSync(secretFile, 'utf8');
    expect(rawDisk).not.toContain(rawToken);
    expect(store.getSecret(SECRET_KEYS.FOLDRUN_TOKEN)).toBe(rawToken);

    const redacted = redactSecrets(`error header token=${rawToken}`, store.listAllSecretValues());
    expect(redacted).toBe('error header token=[REDACTED]');
  });
});
