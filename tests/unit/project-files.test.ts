import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  deleteProjectFile,
  listProjectFiles,
  readProjectFile,
  writeProjectFile,
} from '../../src/main/files/project-files';

let root = '';
let outside = '';
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-pf-'));
  outside = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-out-'));
  fs.writeFileSync(path.join(root, 'AGENTS.md'), '# hi');
  fs.mkdirSync(path.join(root, 'knowledge', 'sub'), { recursive: true });
  fs.writeFileSync(path.join(root, 'knowledge', 'sub', 'مستند.md'), 'سلام');
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src', 'secret.ts'), 'x');
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

describe('project files', () => {
  it('lists only AGENTS.md and the four areas, including non-ASCII names', () => {
    const paths = listProjectFiles(root).map((e) => e.path);
    expect(paths).toEqual(['AGENTS.md', 'knowledge/sub/مستند.md']);
  });

  it('reads and writes inside areas, creating folders', () => {
    writeProjectFile(root, 'memory/notes/today.md', 'remember');
    expect(readProjectFile(root, 'memory/notes/today.md')).toEqual({ content: 'remember', editable: true });
    writeProjectFile(root, 'AGENTS.md', '# new');
    expect(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8')).toBe('# new');
  });

  it('refuses traversal, other folders and absolute paths', () => {
    for (const bad of ['../x.md', 'knowledge/../../x.md', 'src/secret.ts', '/etc/passwd', '.env', 'knowledge/..\\..\\x']) {
      expect(() => writeProjectFile(root, bad, 'x'), bad).toThrow();
      expect(() => readProjectFile(root, bad), bad).toThrow();
    }
  });

  it('refuses a symlink that leads out of the project', () => {
    fs.symlinkSync(outside, path.join(root, 'storage'));
    expect(() => writeProjectFile(root, 'storage/leak.txt', 'x')).toThrow();
    expect(fs.existsSync(path.join(outside, 'leak.txt'))).toBe(false);
  });

  it('refuses oversized and non-text files, and deleting AGENTS.md', () => {
    expect(() => writeProjectFile(root, 'knowledge/big.md', 'a'.repeat(600 * 1024))).toThrow();
    expect(() => writeProjectFile(root, 'storage/a.png', 'x')).toThrow();
    fs.writeFileSync(path.join(root, 'storage.bin'), '');
    fs.mkdirSync(path.join(root, 'storage'));
    fs.writeFileSync(path.join(root, 'storage', 'img.png'), 'x');
    expect(readProjectFile(root, 'storage/img.png').editable).toBe(false);
    expect(() => deleteProjectFile(root, 'AGENTS.md')).toThrow();
    deleteProjectFile(root, 'storage/img.png');
    expect(fs.existsSync(path.join(root, 'storage', 'img.png'))).toBe(false);
  });
});
