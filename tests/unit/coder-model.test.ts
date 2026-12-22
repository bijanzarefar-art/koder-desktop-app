import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readCoderSettings, setCoderSetting } from '../../src/main/files/coder-model';

const dirs: string[] = [];
function project(body?: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coder-'));
  dirs.push(root);
  if (body !== undefined) {
    fs.mkdirSync(path.join(root, 'agents', 'coder'), { recursive: true });
    fs.writeFileSync(path.join(root, 'agents', 'coder', 'agent.md'), body);
  }
  return root;
}
const file = (root: string) => fs.readFileSync(path.join(root, 'agents', 'coder', 'agent.md'), 'utf8');
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe('coder model settings', () => {
  it('reports a project with no coder agent yet, and refuses to write one', () => {
    const root = project();
    expect(readCoderSettings(root)).toEqual({ exists: false });
    expect(() => setCoderSetting(root, 'model', 'opus')).toThrow(/does not exist/);
  });

  it('reads and changes only the model and effort lines, keeping the rest and comments', () => {
    const root = project('---\nname: coder\nmodel: sonnet   # fast\ntools: [read]\n---\n\nBody: model: x\n');
    expect(readCoderSettings(root)).toEqual({ exists: true, model: 'sonnet', effort: undefined });
    setCoderSetting(root, 'model', 'opus');
    setCoderSetting(root, 'effort', 'high');
    expect(file(root)).toBe('---\nname: coder\nmodel: opus   # fast\ntools: [read]\neffort: high\n---\n\nBody: model: x\n');
    setCoderSetting(root, 'effort', null);
    expect(file(root)).not.toContain('effort:');
    expect(readCoderSettings(root).model).toBe('opus');
  });

  it('keeps CRLF files CRLF and rejects odd values', () => {
    const root = project('---\r\nname: coder\r\n---\r\nBody\r\n');
    setCoderSetting(root, 'model', 'haiku');
    expect(file(root)).toBe('---\r\nname: coder\r\nmodel: haiku\r\n---\r\nBody\r\n');
    expect(() => setCoderSetting(root, 'model', 'x\ninjected: 1')).toThrow();
    expect(() => setCoderSetting(root, 'effort', 'extreme')).toThrow();
    for (const retired of ['fast', 'default', 'max', 'MAX']) expect(() => setCoderSetting(root, 'model', retired)).toThrow(/valid model/);
    for (const ok of ['sonnet', 'opus-5.5', 'openai/gpt-5.5']) expect(() => setCoderSetting(root, 'model', ok)).not.toThrow();
  });
});

import { parseCoderSettings, withCoderSetting } from '../../src/main/files/coder-format';

describe('coder frontmatter text (no disk)', () => {
  const text = '---\nname: coder\nmodel: sonnet # default\n---\nBody\n';
  it('reads and rewrites one line, keeping the comment and the body', () => {
    expect(parseCoderSettings(text)).toMatchObject({ exists: true, model: 'sonnet' });
    expect(withCoderSetting(text, 'model', 'opus')).toBe('---\nname: coder\nmodel: opus # default\n---\nBody\n');
    expect(withCoderSetting(text, 'effort', 'high')).toContain('effort: high');
    expect(parseCoderSettings(withCoderSetting(text, 'model', null)).model).toBeUndefined();
  });
  it('refuses odd values and a file with no frontmatter', () => {
    expect(() => withCoderSetting(text, 'model', 'max')).toThrow(/valid model/);
    expect(() => withCoderSetting(text, 'effort', 'extreme')).toThrow(/effort/);
    expect(() => withCoderSetting('no front', 'model', 'opus')).toThrow(/frontmatter/);
  });
});

import { withStderr } from '../../src/main/koder/session-manager';

describe('withStderr', () => {
  it('adds what koder wrote on stderr, without colour codes, once', () => {
    expect(withStderr('did not finish', '\u001b[31mmodel: no credential\u001b[0m\r\n')).toBe('did not finish\n\nmodel: no credential');
    expect(withStderr('boom: model: no credential', 'model: no credential')).toBe('boom: model: no credential');
    expect(withStderr('did not finish', '  \n')).toBe('did not finish');
    expect(withStderr('e', 'x'.repeat(5000)).length).toBeLessThan(2100);
  });
  it('does not repeat a failure koder writes again on stderr behind its ✗ marker', () => {
    const msg = "this is your home folder, which holds foldrun's sign-in (~/.foldrun)";
    expect(withStderr(msg, `\u001b[31m✗ ${msg}\u001b[0m\r\n`)).toBe(msg);
  });
});
