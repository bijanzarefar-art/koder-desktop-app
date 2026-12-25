import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { PendingDiffBundle } from '../../shared/types';
import { diffSnapshots, normalizeLineEndings } from './diff-compute';

const execFileAsync = promisify(execFile);

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'out', 'release', '.next']);
const MAX_SNAPSHOT_FILES = 1500;
const MAX_FILE_BYTES = 512 * 1024;

interface FolderFiles {
  /** Raw bytes, so Reject restores a file exactly: its line endings and its encoding. */
  files: Map<string, Buffer>;
  /** Paths that exist but were not read. */
  unread: Set<string>;
}

export interface ProjectSnapshot extends FolderFiles {
  projectPath: string;
  isGitRepo: boolean;
}

async function isGitRepository(dir: string): Promise<boolean> {
  if (fs.existsSync(path.join(dir, '.git'))) {
    return true;
  }
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--is-inside-work-tree'], {
      cwd: dir,
    });
    return stdout.trim() === 'true';
  } catch {
    return false;
  }
}

/**
 * The folder's text files by relative path, plus the paths that exist but were not read (past the file limit, too
 * large, binary, a symlink). With `before` it reads the same files again and any new ones, never what `before` left
 * unread: those have nothing to compare with or restore, so they must not look like files the turn added.
 * shortcut: a turn's edits to unread files are neither shown nor reverted, read more once projects need it.
 */
function walkFiles(rootDir: string, before?: FolderFiles): FolderFiles {
  const files = new Map<string, Buffer>();
  const unread = new Set<string>();
  const stack: string[] = [rootDir];
  let fresh = 0;

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          stack.push(fullPath);
        }
        continue;
      }
      const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
      if (before?.unread.has(rel)) continue;
      const known = before?.files.has(rel) ?? false;
      const content = entry.isFile() && (known || fresh < MAX_SNAPSHOT_FILES) ? readText(fullPath) : null;
      if (!content) {
        unread.add(rel);
        continue;
      }
      files.set(rel, content);
      if (!known) fresh += 1;
    }
  }
  return { files, unread };
}

/** The file's bytes, or null when it is too large, binary (a NUL byte) or unreadable. */
function readText(fullPath: string): Buffer | null {
  try {
    if (fs.statSync(fullPath).size > MAX_FILE_BYTES) return null;
    const buf = fs.readFileSync(fullPath);
    return buf.includes(0) ? null : buf;
  } catch {
    return null;
  }
}

/** The files whose bytes differ between the two, as text the diff can compare. */
function changedText(files: ReadonlyMap<string, Buffer>, other: ReadonlyMap<string, Buffer>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [rel, buf] of files) {
    if (!other.get(rel)?.equals(buf)) out.set(rel, normalizeLineEndings(buf.toString('utf8')));
  }
  return out;
}

export class DiffEngine {
  private readonly snapshots = new Map<string, ProjectSnapshot>();
  private readonly pending = new Map<string, { bundle: PendingDiffBundle; snapshot: ProjectSnapshot }>();

  async capturePreTurnSnapshot(sessionId: string, projectPath: string): Promise<void> {
    if (!fs.existsSync(projectPath)) return;
    const gitRepo = await isGitRepository(projectPath);
    this.snapshots.set(sessionId, {
      projectPath,
      isGitRepo: gitRepo,
      ...walkFiles(projectPath),
    });
  }

  async computePostTurnDiff(
    sessionId: string,
    projectId: string,
    projectPath: string,
  ): Promise<PendingDiffBundle | null> {
    const before = this.snapshots.get(sessionId);
    if (!before) return null;

    const after = walkFiles(projectPath, before);
    const entries = diffSnapshots(changedText(before.files, after.files), changedText(after.files, before.files));

    if (entries.length === 0) {
      return null;
    }

    const bundle: PendingDiffBundle = {
      sessionId,
      projectId,
      projectPath,
      createdAt: Date.now(),
      files: entries,
      isGitRepo: before.isGitRepo,
    };

    this.pending.set(sessionId, { bundle, snapshot: before });
    return bundle;
  }

  getPending(sessionId: string): PendingDiffBundle | null {
    return this.pending.get(sessionId)?.bundle ?? null;
  }

  approvePending(sessionId: string): void {
    this.pending.delete(sessionId);
    this.snapshots.delete(sessionId);
  }

  rejectAndRevert(sessionId: string): void {
    const entry = this.pending.get(sessionId);
    if (!entry) return;
    const { bundle, snapshot } = entry;

    for (const file of bundle.files) {
      const absPath = path.join(bundle.projectPath, ...file.path.split('/'));
      const original = snapshot.files.get(file.path);
      if (original === undefined) {
        if (fs.existsSync(absPath)) {
          fs.rmSync(absPath, { force: true });
        }
      } else {
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, original);
      }
    }

    this.pending.delete(sessionId);
    this.snapshots.delete(sessionId);
  }
}
