import fs from 'node:fs';
import path from 'node:path';
import type { ProjectFileEntry } from '../../shared/types';

/** The parts of a project the person may browse and edit here. */
export const PROJECT_AREAS = ['knowledge', 'memory', 'state', 'storage'] as const;
const ROOT_FILES = ['AGENTS.md'];
export const MAX_FILE_BYTES = 512 * 1024;
const MAX_ENTRIES = 2000;
const TEXT_EXT = new Set(['.md', '.txt', '.json', '.yaml', '.yml', '.csv', '.toml', '.log', '.html', '.xml', '']);

/** Resolve a relative path inside the project's allowed areas, refusing anything that escapes. */
export function resolveProjectPath(root: string, rel: string): string {
  const normalized = rel.replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || normalized.split('/').includes('..')) {
    throw new Error('Path is outside the project');
  }
  const top = normalized.split('/')[0] ?? '';
  const isRootFile = ROOT_FILES.includes(normalized);
  if (!isRootFile && !(PROJECT_AREAS as readonly string[]).includes(top)) {
    throw new Error('Only AGENTS.md, knowledge, memory, state and storage can be edited here');
  }
  const abs = path.resolve(root, normalized);
  const rootReal = fs.realpathSync(root);
  // Check the nearest existing parent so a symlink cannot lead out of the project.
  let probe = abs;
  while (!fs.existsSync(probe)) probe = path.dirname(probe);
  const real = fs.realpathSync(probe);
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) {
    throw new Error('Path is outside the project');
  }
  return abs;
}

export function listProjectFiles(root: string): ProjectFileEntry[] {
  const out: ProjectFileEntry[] = [];
  for (const f of ROOT_FILES) {
    const abs = path.join(root, f);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      out.push({ path: f, area: 'root', size: fs.statSync(abs).size, mtimeMs: fs.statSync(abs).mtimeMs });
    }
  }
  const walk = (dir: string, area: string): void => {
    if (out.length >= MAX_ENTRIES || !fs.existsSync(dir)) return;
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (d.name.startsWith('.')) continue;
      const abs = path.join(dir, d.name);
      if (d.isSymbolicLink()) continue;
      if (d.isDirectory()) walk(abs, area);
      else if (d.isFile()) {
        const st = fs.statSync(abs);
        out.push({
          path: path.relative(root, abs).split(path.sep).join('/'),
          area,
          size: st.size,
          mtimeMs: st.mtimeMs,
        });
      }
    }
  };
  for (const area of PROJECT_AREAS) walk(path.join(root, area), area);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function readProjectFile(root: string, rel: string): { content: string; editable: boolean } {
  const abs = resolveProjectPath(root, rel);
  const st = fs.statSync(abs);
  if (!st.isFile()) throw new Error('Not a file');
  const textual = TEXT_EXT.has(path.extname(abs).toLowerCase());
  if (!textual || st.size > MAX_FILE_BYTES) {
    return { content: '', editable: false };
  }
  return { content: fs.readFileSync(abs, 'utf8'), editable: true };
}

export function writeProjectFile(root: string, rel: string, content: string): void {
  if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) throw new Error('File is too large to edit here');
  const abs = resolveProjectPath(root, rel);
  if (!TEXT_EXT.has(path.extname(abs).toLowerCase())) throw new Error('Only text files can be edited here');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
}

export function deleteProjectFile(root: string, rel: string): void {
  const abs = resolveProjectPath(root, rel);
  if (ROOT_FILES.includes(rel)) throw new Error('AGENTS.md cannot be deleted here');
  if (!fs.statSync(abs).isFile()) throw new Error('Not a file');
  fs.unlinkSync(abs);
}
