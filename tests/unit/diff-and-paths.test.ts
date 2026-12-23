import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DiffEngine } from '../../src/main/koder/diff-engine';
import { koderVersion, normalizeLineEndings, resolveKoderEntry } from '../../src/main/koder/paths';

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
    expect(fs.readFileSync(targetFile, 'utf8')).toBe('line1\r\nline2\r\n');
    expect(fs.existsSync(path.join(base, 'added.ts'))).toBe(false);
  });

  it('never deletes a file that existed before the turn, and restores bytes that are not UTF-8', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-many-'));
    tempDirs.push(base);
    const count = 1520; // more than a snapshot reads
    for (let i = 0; i < count; i += 1) fs.writeFileSync(path.join(base, `f${i}.txt`), `${i}\n`);
    fs.writeFileSync(path.join(base, 'big.txt'), 'x'.repeat(600 * 1024));
    const legacyBytes = Buffer.from([0xd3, 0xe1, 0xc7, 0xe3, 0x0d, 0x0a]); // windows-1256

    // A small folder of its own for the bytes check: past the limit it would not be read.
    const small = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-small-'));
    tempDirs.push(small);
    fs.writeFileSync(path.join(small, 'legacy.txt'), legacyBytes);

    const engine = new DiffEngine();
    await engine.capturePreTurnSnapshot('many', base);
    await engine.capturePreTurnSnapshot('small', small);
    // The turn frees room under the limit, shrinks the large file and adds one of its own.
    for (let i = 0; i < 100; i += 1) fs.rmSync(path.join(base, `f${i}.txt`));
    fs.writeFileSync(path.join(base, 'big.txt'), 'small now');
    fs.writeFileSync(path.join(base, 'new.txt'), 'new');
    fs.writeFileSync(path.join(small, 'legacy.txt'), 'changed');

    const bundle = await engine.computePostTurnDiff('many', 'p', base);
    expect(bundle!.files.filter((f) => f.status === 'added').map((f) => f.path)).toEqual(['new.txt']);
    engine.rejectAndRevert('many');
    expect(fs.existsSync(path.join(base, 'new.txt'))).toBe(false);
    expect(fs.existsSync(path.join(base, 'big.txt'))).toBe(true);
    for (let i = 100; i < count; i += 1) expect(fs.existsSync(path.join(base, `f${i}.txt`)), `f${i}`).toBe(true);

    await engine.computePostTurnDiff('small', 'p', small);
    engine.rejectAndRevert('small');
    expect(fs.readFileSync(path.join(small, 'legacy.txt')).equals(legacyBytes)).toBe(true);
  });

  it('normalizes CRLF line endings and resolves koder entry precedence', () => {
    expect(normalizeLineEndings('a\r\nb\rc\n')).toBe('a\nb\nc\n');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-res-'));
    tempDirs.push(dir);
    const binPath = path.join(dir, 'koder', 'bin', 'koder.mjs');
    fs.mkdirSync(path.dirname(binPath), { recursive: true });
    fs.writeFileSync(binPath, '// stub', 'utf8');

    expect(resolveKoderEntry({ resourcesPath: dir, envPath: '' })).toBe(binPath);

    expect(koderVersion(binPath)).toBeNull();
    fs.writeFileSync(path.join(dir, 'koder', 'package.json'), '{"version":"1.2.3"}');
    expect(koderVersion(binPath)).toBe('1.2.3');
    expect(koderVersion('koder')).toBeNull();
  });
});
