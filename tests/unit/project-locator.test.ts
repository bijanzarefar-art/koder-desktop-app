import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { projectFolder, readLogUnder, requireProjectFolder } from '../../src/main/files/project-locator';
import type { ProjectRecord } from '../../src/shared/types';

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'loc-'));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const lookup = (map: Record<string, string>) => ({
  getProject: (id: string) => (map[id] ? ({ id, localPath: map[id] } as ProjectRecord) : null),
});

describe('project folder lookup', () => {
  it('finds an existing folder, and says no for unknown ids or folders that are gone', () => {
    const dir = tmp();
    const l = lookup({ a: dir, gone: path.join(dir, 'nope') });
    expect(projectFolder(l, 'a')).toBe(dir);
    expect(projectFolder(l, 'gone')).toBeNull();
    expect(projectFolder(l, 'unknown')).toBeNull();
    expect(() => requireProjectFolder(l, 'gone')).toThrow('Project folder not found');
  });
});

describe('readLogUnder', () => {
  it('reads a log inside the logs folder, reads a missing one as empty, refuses anything outside', () => {
    const logs = tmp();
    fs.writeFileSync(path.join(logs, 'a.log'), 'hello');
    expect(readLogUnder(logs, path.join(logs, 'a.log'))).toBe('hello');
    expect(readLogUnder(logs, path.join(logs, 'missing.log'))).toBe('');
    expect(() => readLogUnder(logs, path.join(logs, '..', 'secret'))).toThrow('Disallowed');
    expect(() => readLogUnder(logs, logs)).toThrow('Disallowed');
    expect(() => readLogUnder(logs, '/etc/hosts')).toThrow('Disallowed');
  });

  it('does not follow a symbolic link out of the logs folder', () => {
    const logs = tmp();
    const secret = path.join(tmp(), 'secret');
    fs.writeFileSync(secret, 'key');
    fs.symlinkSync(secret, path.join(logs, 'link.log'));
    expect(() => readLogUnder(logs, path.join(logs, 'link.log'))).toThrow('Disallowed');
  });
});
