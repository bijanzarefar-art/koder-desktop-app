import fs from 'node:fs';
import path from 'node:path';

export interface GallerySkillFile {
  file: string;
  content: string;
}

const MAX_FILES = 60;
const MAX_BYTES = 2 * 1024 * 1024;

export function isSafeSkillName(name: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(name);
}

/** Make a gallery file path relative to the skill's own folder, or null when it is unsafe. */
export function skillRelativePath(name: string, file: string): string | null {
  let rel = file.replace(/\\/g, '/').replace(/^\.\//, '');
  for (const prefix of [`skills/${name}/`, `${name}/`]) {
    if (rel.startsWith(prefix)) rel = rel.slice(prefix.length);
  }
  if (!rel || rel.startsWith('/') || rel.split('/').some((p) => p === '..' || p === '')) return null;
  return rel;
}

export type InstallResult =
  | { ok: true; dir: string; written: string[] }
  | { ok: false; reason: 'exists' | 'invalid' | 'empty' | 'too-large'; detail?: string };

/** Write a gallery skill into `<project>/skills/<name>/`. Never leaves the project folder. */
export function installGallerySkill(
  projectRoot: string,
  name: string,
  files: GallerySkillFile[],
  overwrite: boolean,
): InstallResult {
  if (!isSafeSkillName(name)) return { ok: false, reason: 'invalid', detail: name };
  if (files.length === 0) return { ok: false, reason: 'empty' };
  if (files.length > MAX_FILES) return { ok: false, reason: 'too-large' };
  const planned: Array<{ rel: string; content: string }> = [];
  let bytes = 0;
  for (const f of files) {
    const rel = skillRelativePath(name, f.file);
    if (!rel) return { ok: false, reason: 'invalid', detail: f.file };
    bytes += Buffer.byteLength(f.content, 'utf8');
    planned.push({ rel, content: f.content });
  }
  if (bytes > MAX_BYTES) return { ok: false, reason: 'too-large' };

  const dir = path.join(projectRoot, 'skills', name);
  const rootReal = fs.realpathSync(projectRoot);
  fs.mkdirSync(path.join(projectRoot, 'skills'), { recursive: true });
  if (fs.realpathSync(path.join(projectRoot, 'skills')).indexOf(rootReal) !== 0) {
    return { ok: false, reason: 'invalid', detail: 'skills' };
  }
  if (fs.existsSync(dir) && !overwrite) return { ok: false, reason: 'exists' };
  const written: string[] = [];
  for (const p of planned) {
    const abs = path.join(dir, p.rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, p.content, 'utf8');
    written.push(p.rel);
  }
  return { ok: true, dir, written };
}

export function isSkillInstalled(projectRoot: string, name: string): boolean {
  return isSafeSkillName(name) && fs.existsSync(path.join(projectRoot, 'skills', name, 'SKILL.md'));
}
