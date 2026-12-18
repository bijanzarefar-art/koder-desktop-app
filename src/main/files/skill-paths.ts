/** Which names and paths a gallery skill may use: no disk. */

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
