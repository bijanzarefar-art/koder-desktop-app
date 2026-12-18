import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { createTwoFilesPatch } from 'diff';
import type { DiffFileEntry, PendingDiffBundle } from '../../shared/types';
import { normalizeLineEndings } from './paths';

const execFileAsync = promisify(execFile);

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'out', 'release', '.next']);
const MAX_SNAPSHOT_FILES = 1500;
const MAX_FILE_BYTES = 512 * 1024;

export interface WorkspaceSnapshot {
  workspacePath: string;
  isGitRepo: boolean;
  files: Map<string, string>;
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

function walkTextFiles(rootDir: string): Map<string, string> {
  const result = new Map<string, string>();
  const stack: string[] = [rootDir];

  while (stack.length > 0 && result.size < MAX_SNAPSHOT_FILES) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (result.size >= MAX_SNAPSHOT_FILES) break;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          stack.push(fullPath);
        }
        continue;
      }
      if (!entry.isFile()) continue;

      try {
        const stat = fs.statSync(fullPath);
        if (stat.size > MAX_FILE_BYTES) continue;
        const buf = fs.readFileSync(fullPath);
        // Skip binary files containing NUL bytes
        if (buf.includes(0)) continue;
        const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
        result.set(rel, normalizeLineEndings(buf.toString('utf8')));
      } catch {
        // ignore unreadable file
      }
    }
  }
  return result;
}

function countPatchLines(patch: string): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of patch.split('\n')) {
    if (line.startsWith('+++') || line.startsWith('---')) continue;
    if (line.startsWith('+')) additions++;
    else if (line.startsWith('-')) deletions++;
  }
  return { additions, deletions };
}

export class DiffEngine {
  private readonly snapshots = new Map<string, WorkspaceSnapshot>();
  private readonly pending = new Map<string, { bundle: PendingDiffBundle; snapshot: WorkspaceSnapshot }>();

  async capturePreTurnSnapshot(sessionId: string, workspacePath: string): Promise<void> {
    if (!fs.existsSync(workspacePath)) return;
    const gitRepo = await isGitRepository(workspacePath);
    const files = walkTextFiles(workspacePath);
    this.snapshots.set(sessionId, {
      workspacePath,
      isGitRepo: gitRepo,
      files,
    });
  }

  async computePostTurnDiff(
    sessionId: string,
    workspaceId: string,
    workspacePath: string,
  ): Promise<PendingDiffBundle | null> {
    const before = this.snapshots.get(sessionId);
    if (!before) return null;

    const afterFiles = walkTextFiles(workspacePath);
    const entries: DiffFileEntry[] = [];
    const seen = new Set<string>();

    for (const [rel, afterText] of afterFiles.entries()) {
      seen.add(rel);
      const beforeText = before.files.get(rel);
      if (beforeText === undefined) {
        const patch = normalizeLineEndings(
          createTwoFilesPatch(`/dev/null`, `b/${rel}`, '', afterText, '', ''),
        );
        const { additions, deletions } = countPatchLines(patch);
        entries.push({ path: rel, status: 'added', additions, deletions, patch });
      } else if (beforeText !== afterText) {
        const patch = normalizeLineEndings(
          createTwoFilesPatch(`a/${rel}`, `b/${rel}`, beforeText, afterText, '', ''),
        );
        const { additions, deletions } = countPatchLines(patch);
        entries.push({ path: rel, status: 'modified', additions, deletions, patch });
      }
    }

    for (const [rel, beforeText] of before.files.entries()) {
      if (!seen.has(rel)) {
        const patch = normalizeLineEndings(
          createTwoFilesPatch(`a/${rel}`, `/dev/null`, beforeText, '', '', ''),
        );
        const { additions, deletions } = countPatchLines(patch);
        entries.push({ path: rel, status: 'deleted', additions, deletions, patch });
      }
    }

    if (entries.length === 0) {
      return null;
    }

    const bundle: PendingDiffBundle = {
      sessionId,
      workspaceId,
      workspacePath,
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
      const absPath = path.join(bundle.workspacePath, ...file.path.split('/'));
      const original = snapshot.files.get(file.path);
      if (original === undefined) {
        if (fs.existsSync(absPath)) {
          fs.rmSync(absPath, { force: true });
        }
      } else {
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, original, 'utf8');
      }
    }

    this.pending.delete(sessionId);
    this.snapshots.delete(sessionId);
  }
}
