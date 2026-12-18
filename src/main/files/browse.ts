import fs from 'node:fs';
import path from 'node:path';
import type { BrowseEntry, BrowsePreview } from '../../shared/types';

/** The most entries shown for one folder, and the most text shown for one file. */
export const MAX_DIR_ENTRIES = 1000;
export const MAX_PREVIEW_BYTES = 256 * 1024;
/** Folders that are never useful to browse and can hold tens of thousands of entries. */
const HIDDEN_NAMES = new Set(['.git', '.DS_Store', 'Thumbs.db']);

/**
 * A path inside `root`, from a relative path the window sent. Refuses `..`, absolute paths and anything whose real
 * location (after symbolic links) is outside the folder. An empty path is the folder itself.
 */
export function resolveInside(root: string, rel: string): string {
  const normalized = rel.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized) || normalized.split('/').includes('..') || normalized.includes('\0')) {
    throw new Error('Path is outside the folder');
  }
  const abs = path.resolve(root, normalized);
  const rootReal = fs.realpathSync(root);
  const real = fs.realpathSync(abs);
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) throw new Error('Path is outside the folder');
  return abs;
}

/** One level of a folder: folders first, then files, each sorted by name. Symbolic links are left out. */
export function listDirectory(root: string, rel: string): { entries: BrowseEntry[]; truncated: boolean } {
  const dir = resolveInside(root, rel);
  if (!fs.statSync(dir).isDirectory()) throw new Error('Not a folder');
  const entries: BrowseEntry[] = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (HIDDEN_NAMES.has(d.name) || d.isSymbolicLink()) continue;
    const isDir = d.isDirectory();
    if (!isDir && !d.isFile()) continue;
    let size = 0;
    if (!isDir) {
      try {
        size = fs.statSync(path.join(dir, d.name)).size;
      } catch {
        continue; // vanished while listing
      }
    }
    entries.push({ name: d.name, kind: isDir ? 'dir' : 'file', size });
  }
  entries.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.kind === 'dir' ? -1 : 1));
  return { entries: entries.slice(0, MAX_DIR_ENTRIES), truncated: entries.length > MAX_DIR_ENTRIES };
}

/** The start of a text file for looking at. A file with binary content is not shown, only described. */
export function previewFile(root: string, rel: string): BrowsePreview {
  const abs = resolveInside(root, rel);
  const st = fs.statSync(abs);
  if (!st.isFile()) throw new Error('Not a file');
  const fd = fs.openSync(abs, 'r');
  try {
    const buf = Buffer.alloc(Math.min(st.size, MAX_PREVIEW_BYTES));
    const read = fs.readSync(fd, buf, 0, buf.length, 0);
    const head = buf.subarray(0, read);
    if (head.includes(0)) return { kind: 'binary', size: st.size };
    // A cut in the middle of a character is not an error: drop the broken end.
    const text = new TextDecoder('utf-8').decode(head).replace(/\uFFFD$/, '');
    return { kind: 'text', size: st.size, content: text, truncated: st.size > read };
  } finally {
    fs.closeSync(fd);
  }
}
