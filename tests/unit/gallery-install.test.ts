import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installGallerySkill, isSkillInstalled, skillRelativePath } from '../../src/main/files/gallery-install';

let root = '';
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-gal-'));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('installGallerySkill', () => {
  it('writes files into skills/<name>/ and normalizes prefixes', () => {
    const res = installGallerySkill(root, 'pdf', [
      { file: 'SKILL.md', content: '---\nname: pdf\n---' },
      { file: 'skills/pdf/scripts/run.py', content: 'print(1)' },
    ], false);
    expect(res).toMatchObject({ ok: true, written: ['SKILL.md', 'scripts/run.py'] });
    expect(isSkillInstalled(root, 'pdf')).toBe(true);
    expect(fs.readFileSync(path.join(root, 'skills/pdf/scripts/run.py'), 'utf8')).toBe('print(1)');
  });

  it('does not overwrite unless asked', () => {
    const f = [{ file: 'SKILL.md', content: 'v1' }];
    installGallerySkill(root, 'x', f, false);
    expect(installGallerySkill(root, 'x', [{ file: 'SKILL.md', content: 'v2' }], false)).toMatchObject({ ok: false, reason: 'exists' });
    expect(fs.readFileSync(path.join(root, 'skills/x/SKILL.md'), 'utf8')).toBe('v1');
    expect(installGallerySkill(root, 'x', [{ file: 'SKILL.md', content: 'v2' }], true).ok).toBe(true);
    expect(fs.readFileSync(path.join(root, 'skills/x/SKILL.md'), 'utf8')).toBe('v2');
  });

  it('rejects traversal, bad names and empty/oversized sets', () => {
    expect(installGallerySkill(root, '../evil', [{ file: 'SKILL.md', content: '' }], true).ok).toBe(false);
    expect(installGallerySkill(root, 'a', [{ file: '../../x', content: '' }], true).ok).toBe(false);
    expect(installGallerySkill(root, 'a', [{ file: '/etc/x', content: '' }], true).ok).toBe(false);
    expect(installGallerySkill(root, 'a', [], true)).toMatchObject({ reason: 'empty' });
    expect(installGallerySkill(root, 'a', [{ file: 'big', content: 'x'.repeat(3 * 1024 * 1024) }], true)).toMatchObject({ reason: 'too-large' });
    expect(fs.existsSync(path.join(root, 'evil'))).toBe(false);
    expect(skillRelativePath('a', 'a/b//c')).toBeNull();
  });
});
