import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listDirectory, MAX_PREVIEW_BYTES, previewFile, resolveInside } from '../../src/main/files/browse';

let base: string;
let root: string;
beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'koder-browse-')));
  root = path.join(base, 'پروژه من');
  fs.mkdirSync(path.join(root, 'src', 'deep folder'), { recursive: true });
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, 'README.md'), '# سلام\n');
  fs.writeFileSync(path.join(root, 'src', 'a.ts'), 'export {};\n');
  fs.writeFileSync(path.join(root, 'bin.dat'), Buffer.from([1, 2, 0, 3]));
});
afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

describe('listDirectory', () => {
  it('lists one level, folders first then files by name, without .git (Persian and spaces are fine)', () => {
    expect(listDirectory(root, '').entries.map((e) => `${e.kind}:${e.name}`)).toEqual(['dir:src', 'file:bin.dat', 'file:README.md']);
    expect(listDirectory(root, 'src').entries.map((e) => e.name)).toEqual(['deep folder', 'a.ts']);
    expect(listDirectory(root, 'src/deep folder').entries).toEqual([]);
  });
  it('leaves symbolic links out, so a link cannot lead out of the folder', () => {
    fs.symlinkSync(base, path.join(root, 'escape'));
    expect(listDirectory(root, '').entries.map((e) => e.name)).not.toContain('escape');
    expect(() => listDirectory(root, 'escape')).toThrow(/outside/);
  });
  it('refuses a file where a folder is expected', () => {
    expect(() => listDirectory(root, 'README.md')).toThrow(/Not a folder/);
  });
});

describe('resolveInside', () => {
  it('refuses parent paths, absolute paths, drive letters and null bytes', () => {
    for (const bad of ['..', '../x', 'src/../../x', '/etc', 'C:\\Windows', 'a\0b', 'src\\..\\..\\x']) {
      expect(() => resolveInside(root, bad), bad).toThrow(/outside/);
    }
    expect(resolveInside(root, '')).toBe(root);
    expect(resolveInside(root, 'src/a.ts')).toBe(path.join(root, 'src', 'a.ts'));
  });
});

describe('previewFile', () => {
  it('shows text, describes binary files and cuts long ones', () => {
    expect(previewFile(root, 'README.md')).toEqual({ kind: 'text', size: 11, content: '# سلام\n', truncated: false });
    expect(previewFile(root, 'bin.dat')).toEqual({ kind: 'binary', size: 4 });
    fs.writeFileSync(path.join(root, 'big.txt'), 'é'.repeat(MAX_PREVIEW_BYTES)); // 2 bytes each: cut in the middle of a character
    const big = previewFile(root, 'big.txt');
    expect(big.kind === 'text' && big.truncated).toBe(true);
    expect(big.kind === 'text' && big.content.includes('\uFFFD')).toBe(false);
  });
  it('refuses a folder, a path that escapes and a link out', () => {
    fs.writeFileSync(path.join(base, 'secret.txt'), 'x');
    fs.symlinkSync(path.join(base, 'secret.txt'), path.join(root, 'link.txt'));
    expect(() => previewFile(root, 'src')).toThrow(/Not a file/);
    expect(() => previewFile(root, '../secret.txt')).toThrow(/outside/);
    expect(() => previewFile(root, 'link.txt')).toThrow(/outside/);
  });
});
