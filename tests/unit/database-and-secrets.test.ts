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
  it('persists projects, sessions, messages, schedules, and runs cleanly', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-db-'));
    tempDirs.push(dir);
    const db = openDatabase(path.join(dir, 'app.sqlite'));
    const repos = new KoderRepositories(db);

    const ws = repos.createProject({
      name: 'پروژه تست',
      localPath: path.join(dir, 'پروژه فارسی با فاصله'),
    });
    expect(ws.defaultMode).toBe('local');
    expect(ws.permissionPolicy).toBe('ask');
    expect(ws.allowOutsideSandbox).toBe(true);

    const session = repos.createSession({
      projectId: ws.id,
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
      projectId: ws.id,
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

    const created = repos.createProject({ name: 'A', localPath: path.join(dir, 'a') });
    expect(created.allowOutsideSandbox).toBe(true);
    expect(repos.updateProject({ id: created.id, allowOutsideSandbox: false }).allowOutsideSandbox).toBe(false);
    // Another change keeps the stored choice.
    expect(repos.updateProject({ id: created.id, name: 'B' }).allowOutsideSandbox).toBe(false);
    expect(repos.createProject({ name: 'C', localPath: path.join(dir, 'c'), allowOutsideSandbox: false }).allowOutsideSandbox).toBe(false);
    db.close();
  });

  it('adds allow_outside_sandbox to a database made before the setting existed (default on)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-db-migrate-outside-'));
    tempDirs.push(dir);
    const file = path.join(dir, 'app.sqlite');
    const old = new Database(file);
    old.exec(`CREATE TABLE projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      local_path TEXT NOT NULL UNIQUE,
      cloud_project TEXT,
      default_mode TEXT NOT NULL DEFAULT 'local',
      permission_policy TEXT NOT NULL DEFAULT 'ask',
      resource_preset TEXT NOT NULL DEFAULT 'default',
      local_only INTEGER NOT NULL DEFAULT 0,
      pinned INTEGER NOT NULL DEFAULT 0,
      last_opened_at INTEGER NOT NULL)`);
    old.prepare("INSERT INTO projects (id, name, local_path, last_opened_at) VALUES ('w', 'old', '/tmp/old', 1)").run();
    old.close();

    const db = openDatabase(file);
    const repos = new KoderRepositories(db);
    expect(repos.getProject('w')?.allowOutsideSandbox).toBe(true);
    repos.updateProject({ id: 'w', allowOutsideSandbox: false });
    expect(repos.getProject('w')?.allowOutsideSandbox).toBe(false);
    db.close();
  });

  it('renames a database made before the rename (workspaces table, cloud_workspace and workspace_id columns)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-db-rename-'));
    tempDirs.push(dir);
    const file = path.join(dir, 'app.sqlite');
    const old = new Database(file);
    old.pragma('foreign_keys = ON');
    old.exec(`
      CREATE TABLE workspaces (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, local_path TEXT NOT NULL UNIQUE, cloud_workspace TEXT,
        default_mode TEXT NOT NULL DEFAULT 'local', permission_policy TEXT NOT NULL DEFAULT 'ask',
        resource_preset TEXT NOT NULL DEFAULT 'default', local_only INTEGER NOT NULL DEFAULT 0,
        allow_outside_sandbox INTEGER NOT NULL DEFAULT 1, pinned INTEGER NOT NULL DEFAULT 0,
        last_opened_at INTEGER NOT NULL);
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, workspace_id TEXT REFERENCES workspaces(id) ON DELETE SET NULL, mode TEXT NOT NULL,
        title TEXT NOT NULL, koder_context_id TEXT, assistant_mode INTEGER NOT NULL DEFAULT 0,
        crashed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE TABLE local_schedules (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        prompt TEXT NOT NULL, cron_expr TEXT NOT NULL, timezone TEXT NOT NULL DEFAULT 'UTC',
        permission_policy TEXT NOT NULL DEFAULT 'ask', missed_policy TEXT NOT NULL DEFAULT 'skip',
        timeout_sec INTEGER NOT NULL DEFAULT 300, enabled INTEGER NOT NULL DEFAULT 1, next_run_at INTEGER);
      INSERT INTO workspaces (id, name, local_path, cloud_workspace, last_opened_at) VALUES ('w1', 'Old', '/tmp/old', 'cloud-x', 1);
      INSERT INTO sessions (id, workspace_id, mode, title, created_at, updated_at) VALUES ('s1', 'w1', 'code', 'Hi', 1, 1);
      INSERT INTO local_schedules (id, name, workspace_id, prompt, cron_expr) VALUES ('l1', 'Nightly', 'w1', 'p', '0 2 * * *');
    `);
    old.close();

    const db = openDatabase(file);
    const repos = new KoderRepositories(db);
    const project = repos.getProject('w1');
    expect(project?.name).toBe('Old');
    expect(project?.cloudProject).toBe('cloud-x');
    expect(repos.listSessions('w1').map((s) => s.id)).toEqual(['s1']);
    expect(repos.listLocalSchedules().map((s) => [s.id, s.projectId])).toEqual([['l1', 'w1']]);
    db.close();
  });

  it('leaves the old database untouched when the rename cannot finish', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-db-half-'));
    tempDirs.push(dir);
    const file = path.join(dir, 'app.sqlite');
    const old = new Database(file);
    // The last step fails: the new column name is already taken.
    old.exec(`CREATE TABLE workspaces (id TEXT PRIMARY KEY, cloud_workspace TEXT);
      CREATE TABLE local_schedules (id TEXT, workspace_id TEXT, project_id TEXT);`);
    old.close();
    expect(() => openDatabase(file)).toThrow();
    const after = new Database(file);
    const columns = after.prepare('PRAGMA table_info(workspaces)').all() as Array<{ name: string }>;
    expect(columns.map((c) => c.name)).toEqual(['id', 'cloud_workspace']);
    after.close();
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

  it('sets a damaged secrets file aside instead of overwriting it', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-sec-bad-'));
    tempDirs.push(dir);
    const file = path.join(dir, 'secrets.enc.json');
    fs.writeFileSync(file, '{"foldrun_token": "abc');
    const store = new SecretStore(file, {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    store.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'new-token-123');
    expect(store.getSecret(SECRET_KEYS.FOLDRUN_TOKEN)).toBe('new-token-123');
    expect(fs.readFileSync(`${file}.corrupt`, 'utf8')).toBe('{"foldrun_token": "abc');
    expect(fs.readdirSync(dir).sort()).toEqual(['secrets.enc.json', 'secrets.enc.json.corrupt']);
  });

  it('sets a secrets file holding a JSON array aside and still saves new secrets', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-sec-arr-'));
    tempDirs.push(dir);
    const file = path.join(dir, 'secrets.enc.json');
    fs.writeFileSync(file, '[]');
    const store = new SecretStore(file, {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    store.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, 'new-token-456');
    expect(store.getSecret(SECRET_KEYS.FOLDRUN_TOKEN)).toBe('new-token-456');
    expect(fs.readFileSync(`${file}.corrupt`, 'utf8')).toBe('[]');
  });

  it('leaves a secrets path that cannot be read where it is', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-sec-read-'));
    tempDirs.push(dir);
    const file = path.join(dir, 'secrets.enc.json');
    fs.mkdirSync(file);
    const store = new SecretStore(file, {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    expect(store.getSecret(SECRET_KEYS.FOLDRUN_TOKEN)).toBeNull();
    expect(fs.statSync(file).isDirectory()).toBe(true);
    expect(fs.existsSync(`${file}.corrupt`)).toBe(false);
  });
});
