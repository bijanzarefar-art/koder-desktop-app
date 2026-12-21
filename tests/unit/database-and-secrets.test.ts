import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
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
    expect(ws.allowOutsideSandbox).toBe(true);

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

  it('keeps allowOutsideSandbox per project (on by default, a project can turn it off)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-db-outside-'));
    tempDirs.push(dir);
    const db = openDatabase(path.join(dir, 'app.sqlite'));
    const repos = new KoderRepositories(db);

    const created = repos.createWorkspace({ name: 'A', localPath: path.join(dir, 'a') });
    expect(created.allowOutsideSandbox).toBe(true);
    expect(repos.updateWorkspace({ id: created.id, allowOutsideSandbox: false }).allowOutsideSandbox).toBe(false);
    // Another change keeps the stored choice.
    expect(repos.updateWorkspace({ id: created.id, name: 'B' }).allowOutsideSandbox).toBe(false);
    expect(repos.createWorkspace({ name: 'C', localPath: path.join(dir, 'c'), allowOutsideSandbox: false }).allowOutsideSandbox).toBe(false);
    db.close();
  });

  it('adds allow_outside_sandbox to a database made before the setting existed (default on)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-db-migrate-outside-'));
    tempDirs.push(dir);
    const file = path.join(dir, 'app.sqlite');
    const old = new Database(file);
    old.exec(`CREATE TABLE workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      local_path TEXT NOT NULL UNIQUE,
      cloud_workspace TEXT,
      default_mode TEXT NOT NULL DEFAULT 'local',
      permission_policy TEXT NOT NULL DEFAULT 'ask',
      resource_preset TEXT NOT NULL DEFAULT 'default',
      local_only INTEGER NOT NULL DEFAULT 0,
      pinned INTEGER NOT NULL DEFAULT 0,
      last_opened_at INTEGER NOT NULL)`);
    old.prepare("INSERT INTO workspaces (id, name, local_path, last_opened_at) VALUES ('w', 'old', '/tmp/old', 1)").run();
    old.close();

    const db = openDatabase(file);
    const repos = new KoderRepositories(db);
    expect(repos.getWorkspace('w')?.allowOutsideSandbox).toBe(true);
    repos.updateWorkspace({ id: 'w', allowOutsideSandbox: false });
    expect(repos.getWorkspace('w')?.allowOutsideSandbox).toBe(false);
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
