import fs from 'node:fs';
import path from 'node:path';

import { isSafeSkillName, skillRelativePath } from './skill-paths';

export { isSafeSkillName, skillRelativePath } from './skill-paths';

export interface GallerySkillFile {
  file: string;
  content: string;
}

const MAX_FILES = 60;
const MAX_BYTES = 2 * 1024 * 1024;

export type InstallResult =
  | { ok: true; dir: string; written: string[] }
  | { ok: false; reason: 'exists' | 'invalid' | 'empty' | 'too-large'; detail?: string };

/** Whether writing `abs` stays in `rootReal` once symbolic links are followed. A dangling link counts as outside. */
function landsInside(rootReal: string, abs: string): boolean {
  try {
    let probe = abs;
    while (!fs.lstatSync(probe, { throwIfNoEntry: false })) probe = path.dirname(probe);
    const real = fs.realpathSync(probe);
    return real === rootReal || real.startsWith(rootReal + path.sep);
  } catch {
    // A path whose parent is a regular file raises ENOTDIR here; it cannot be written inside.
    return false;
  }
}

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
  if (fs.existsSync(dir) && !overwrite) return { ok: false, reason: 'exists' };
  // Checked for every file before the first is written, so a refused install leaves nothing half done.
  const escaping = planned.find((p) => !landsInside(rootReal, path.join(dir, p.rel)));
  if (escaping) return { ok: false, reason: 'invalid', detail: escaping.rel };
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
