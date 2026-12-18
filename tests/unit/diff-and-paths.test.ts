import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DiffEngine } from '../../src/main/koder/diff-engine';
import { normalizeLineEndings, resolveKoderEntry } from '../../src/main/koder/paths';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('DiffEngine & Path utilities', () => {
  it('normalizes CRLF/LF and computes/reverts diffs in non-Git folders with Persian/spaced paths', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'koder diff پروژه '));
    tempDirs.push(base);

    const targetFile = path.join(base, 'notes.txt');
    fs.writeFileSync(targetFile, 'line1\r\nline2\r\n', 'utf8');

    const engine = new DiffEngine();
    await engine.capturePreTurnSnapshot('sess-1', base);

    fs.writeFileSync(targetFile, 'line1\nline2-edited\n', 'utf8');
    fs.writeFileSync(path.join(base, 'added.ts'), 'export const ok = true;\n', 'utf8');

    const bundle = await engine.computePostTurnDiff('sess-1', 'ws-1', base);
    expect(bundle).not.toBeNull();
    expect(bundle!.isGitRepo).toBe(false);
    expect(bundle!.files).toHaveLength(2);
    expect(bundle!.files.find((f) => f.path === 'notes.txt')?.status).toBe('modified');
    expect(bundle!.files.find((f) => f.path === 'added.ts')?.status).toBe('added');

    engine.rejectAndRevert('sess-1');
    expect(fs.readFileSync(targetFile, 'utf8')).toBe('line1\nline2\n');
    expect(fs.existsSync(path.join(base, 'added.ts'))).toBe(false);
  });

  it('normalizes CRLF line endings and resolves koder entry precedence', () => {
    expect(normalizeLineEndings('a\r\nb\rc\n')).toBe('a\nb\nc\n');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-res-'));
    tempDirs.push(dir);
    const binPath = path.join(dir, 'koder', 'bin', 'koder.mjs');
    fs.mkdirSync(path.dirname(binPath), { recursive: true });
    fs.writeFileSync(binPath, '// stub', 'utf8');

    expect(resolveKoderEntry({ resourcesPath: dir, envPath: '' })).toBe(binPath);
  });
});
