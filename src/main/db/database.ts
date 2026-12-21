import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { SCHEMA_SQL } from './schema';

export function openDatabase(dbPath: string): Database.Database {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA_SQL);
  migrateResourcePreset(db);
  migrateWorkspaceColumns(db);
  return db;
}

/** Columns added to workspaces after their first release: an older database gets them, rows kept. */
function migrateWorkspaceColumns(db: Database.Database): void {
  const columns = db.prepare('PRAGMA table_info(workspaces)').all() as Array<{ name: string }>;
  if (!columns.some((c) => c.name === 'allow_outside_sandbox')) {
    // On by default (the chat may run ssh or reach the local network outside koder's sandbox); a project turns it off.
    db.exec('ALTER TABLE workspaces ADD COLUMN allow_outside_sandbox INTEGER NOT NULL DEFAULT 1');
  }
}

/**
 * Older databases limit resource_preset to three values with a CHECK. SQLite cannot drop a CHECK,
 * so the table is rebuilt once. Rows on the old plain `balanced` now follow the default profile
 * (which starts as balanced, so nothing changes for them).
 */
function migrateResourcePreset(db: Database.Database): void {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'workspaces'").get() as
    | { sql: string }
    | undefined;
  if (!row || !/resource_preset[^,]*CHECK/i.test(row.sql)) return;
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      const create = row.sql
        .replace(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["`]?workspaces["`]?/i, 'CREATE TABLE workspaces_new')
        .replace(/resource_preset\s+TEXT[^,]*CHECK\s*\((?:[^()]|\([^()]*\))*\)/i, "resource_preset TEXT NOT NULL DEFAULT 'default'");
      db.exec(create);
      db.exec(
        `INSERT INTO workspaces_new SELECT id, name, local_path, cloud_workspace, default_mode, permission_policy,
           CASE resource_preset WHEN 'balanced' THEN 'default' ELSE resource_preset END,
           local_only, pinned, last_opened_at FROM workspaces`,
      );
      db.exec('DROP TABLE workspaces');
      db.exec('ALTER TABLE workspaces_new RENAME TO workspaces');
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}
