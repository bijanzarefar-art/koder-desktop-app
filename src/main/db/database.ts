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
  migrateLegacyNames(db);
  db.exec(SCHEMA_SQL);
  migrateResourcePreset(db);
  migrateProjectColumns(db);
  return db;
}

/**
 * Databases from before the rename call the local project "workspace" (table `workspaces`, column
 * `cloud_workspace`, and `workspace_id` in sessions and schedules). Rename them in place so the rows stay linked.
 */
function migrateLegacyNames(db: Database.Database): void {
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map(
    (t) => t.name,
  );
  const columnsOf = (table: string) => db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  // All or nothing: a half-renamed database would not open again.
  db.transaction(() => {
    if (tables.includes('workspaces') && !tables.includes('projects')) {
      db.exec('ALTER TABLE workspaces RENAME TO projects');
      if (columnsOf('projects').some((c) => c.name === 'cloud_workspace')) {
        db.exec('ALTER TABLE projects RENAME COLUMN cloud_workspace TO cloud_project');
      }
    }
    for (const table of ['sessions', 'local_schedules']) {
      if (tables.includes(table) && columnsOf(table).some((c) => c.name === 'workspace_id')) {
        db.exec(`ALTER TABLE ${table} RENAME COLUMN workspace_id TO project_id`);
      }
    }
  })();
}

/** Columns added to projects after their first release: an older database gets them, rows kept. */
function migrateProjectColumns(db: Database.Database): void {
  const columns = db.prepare('PRAGMA table_info(projects)').all() as Array<{ name: string }>;
  if (!columns.some((c) => c.name === 'allow_outside_sandbox')) {
    // On by default (the chat may run ssh or reach the local network outside koder's sandbox); a project turns it off.
    db.exec('ALTER TABLE projects ADD COLUMN allow_outside_sandbox INTEGER NOT NULL DEFAULT 1');
  }
}

/**
 * Older databases limit resource_preset to three values with a CHECK. SQLite cannot drop a CHECK,
 * so the table is rebuilt once. Rows on the old plain `balanced` now follow the default profile
 * (which starts as balanced, so nothing changes for them).
 */
function migrateResourcePreset(db: Database.Database): void {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'projects'").get() as
    | { sql: string }
    | undefined;
  if (!row || !/resource_preset[^,]*CHECK/i.test(row.sql)) return;
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      const create = row.sql
        .replace(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["`]?projects["`]?/i, 'CREATE TABLE projects_new')
        .replace(/resource_preset\s+TEXT[^,]*CHECK\s*\((?:[^()]|\([^()]*\))*\)/i, "resource_preset TEXT NOT NULL DEFAULT 'default'");
      db.exec(create);
      db.exec(
        `INSERT INTO projects_new SELECT id, name, local_path, cloud_project, default_mode, permission_policy,
           CASE resource_preset WHEN 'balanced' THEN 'default' ELSE resource_preset END,
           local_only, pinned, last_opened_at FROM projects`,
      );
      db.exec('DROP TABLE projects');
      db.exec('ALTER TABLE projects_new RENAME TO projects');
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}
