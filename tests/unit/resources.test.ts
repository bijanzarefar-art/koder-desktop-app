import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { isResourceSpec, isValidProfileName, resolveResources } from '../../src/shared/resources';
import { openDatabase } from '../../src/main/db/database';
import { buildKoderArgs } from '../../src/main/koder/permission-gate';

describe('resource specs', () => {
  it('accepts what koder takes and nothing that could be an extra argument', () => {
    for (const ok of ['balanced', 'off', 'cpu=2,memory=4Gi', 'cpu=0.5', 'memory=512Mi', 'memory=2Gi,cpu=1']) expect(isResourceSpec(ok)).toBe(true);
    for (const bad of ['', 'Balanced', 'cpu=', 'cpu=2;rm', 'cpu=2 --yes', 'memory=4GB', 'cpu=2,memory=4Gi,x=1', '--yes']) expect(isResourceSpec(bad)).toBe(false);
  });
  it('checks profile names', () => {
    expect(isValidProfileName('Heavy builds')).toBe(true);
    expect(isValidProfileName('پروژه سنگین')).toBe(true);
    expect(isValidProfileName(' x')).toBe(false);
    expect(isValidProfileName('a'.repeat(41))).toBe(false);
  });
  it('follows the default profile unless the project has its own limit', () => {
    const s = { defaultResources: 'cpu=1,memory=2Gi' };
    expect(resolveResources('default', s)).toBe('cpu=1,memory=2Gi');
    expect(resolveResources(undefined, s)).toBe('cpu=1,memory=2Gi');
    expect(resolveResources('off', s)).toBe('off');
    expect(resolveResources('junk --yes', s)).toBe('cpu=1,memory=2Gi');
    expect(resolveResources('default', { defaultResources: 'junk' })).toBe('balanced');
  });
  it('passes the resolved spec to koder', () => {
    const args = buildKoderArgs({ workspacePath: '/p', mode: 'local', permissionPolicy: 'ask', resourcePreset: resolveResources('default', { defaultResources: 'cpu=1,memory=2Gi' }), localOnly: false });
    expect(args).toContain('--resources');
    expect(args).toContain('cpu=1,memory=2Gi');
  });
});

describe('database migration', () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

  it('rebuilds an old workspaces table so any spec fits, keeping rows and links', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
    dirs.push(dir);
    const file = path.join(dir, 'k.sqlite');
    const old = new Database(file);
    old.exec(`CREATE TABLE workspaces (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, local_path TEXT NOT NULL UNIQUE, cloud_workspace TEXT,
      default_mode TEXT NOT NULL DEFAULT 'local' CHECK (default_mode IN ('local', 'cloud')),
      permission_policy TEXT NOT NULL DEFAULT 'ask' CHECK (permission_policy IN ('ask', 'auto_approve')),
      resource_preset TEXT NOT NULL DEFAULT 'balanced' CHECK (resource_preset IN ('balanced', 'cpu=2,memory=4Gi', 'off')),
      local_only INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0, last_opened_at INTEGER NOT NULL);
      INSERT INTO workspaces VALUES ('a','A','/a',NULL,'local','ask','balanced',0,0,1),('b','B','/b',NULL,'local','ask','cpu=2,memory=4Gi',0,1,2);`);
    old.close();

    const db = openDatabase(file);
    const rows = db.prepare('SELECT id, resource_preset, pinned FROM workspaces ORDER BY id').all();
    expect(rows).toEqual([{ id: 'a', resource_preset: 'default', pinned: 0 }, { id: 'b', resource_preset: 'cpu=2,memory=4Gi', pinned: 1 }]);
    db.prepare("UPDATE workspaces SET resource_preset = 'cpu=3,memory=6Gi' WHERE id = 'a'").run();
    expect(db.prepare("SELECT resource_preset FROM workspaces WHERE id = 'a'").get()).toEqual({ resource_preset: 'cpu=3,memory=6Gi' });
    db.close();
    openDatabase(file).close(); // a second open does nothing
  });
});
