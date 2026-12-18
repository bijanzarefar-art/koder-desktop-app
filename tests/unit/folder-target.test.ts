import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveFolderTarget } from '../../src/main/files/folder-target';
import type { SessionRecord, WorkspaceRecord } from '../../src/shared/types';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-folder-'));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('resolveFolderTarget', () => {
  const project = () => {
    const dir = path.join(root, 'پروژه من', 'nested folder');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  };
  const repos = (dir: string) => ({
    getWorkspace: (id: string) => (id === 'w1' ? ({ id, localPath: dir } as WorkspaceRecord) : null),
    getSession: (id: string) =>
      id === 's1' ? ({ id, workspaceId: 'w1' } as SessionRecord) : id === 's2' ? ({ id, workspaceId: null } as SessionRecord) : null,
  });

  it('finds a project folder, and the folder of a conversation in a project (spaces and Persian are fine)', () => {
    const dir = project();
    expect(resolveFolderTarget({ kind: 'workspace', id: 'w1' }, repos(dir), path.join(root, 'chat'))).toBe(dir);
    expect(resolveFolderTarget({ kind: 'session', id: 's1' }, repos(dir), path.join(root, 'chat'))).toBe(dir);
  });
  it('a chat with no project works in the shared chat folder, which is created if missing', () => {
    const chat = path.join(root, 'chat');
    expect(resolveFolderTarget({ kind: 'session', id: 's2' }, repos(project()), chat)).toBe(chat);
    expect(fs.existsSync(chat)).toBe(true);
  });
  it('says so when the project, the conversation or the folder is gone', () => {
    const dir = project();
    expect(() => resolveFolderTarget({ kind: 'workspace', id: 'nope' }, repos(dir), root)).toThrow(/Project not found/);
    expect(() => resolveFolderTarget({ kind: 'session', id: 'nope' }, repos(dir), root)).toThrow(/Conversation not found/);
    fs.rmSync(dir, { recursive: true });
    expect(() => resolveFolderTarget({ kind: 'workspace', id: 'w1' }, repos(dir), root)).toThrow(/no longer exists/);
  });
});

import { resolveFolderToOpen } from '../../src/main/files/folder-target';

describe('resolveFolderToOpen', () => {
  it('shows the project folder, a nested folder, or the folder a file is in; never outside', () => {
    const dir = path.join(root, 'my project');
    fs.mkdirSync(path.join(dir, 'src', 'deep'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'a.ts'), 'x');
    const repos = {
      getWorkspace: (id: string) => (id === 'w1' ? ({ id, localPath: dir } as WorkspaceRecord) : null),
      getSession: () => null,
    };
    const t = { kind: 'workspace', id: 'w1' } as const;
    expect(resolveFolderToOpen(t, '', repos, root)).toBe(dir);
    expect(resolveFolderToOpen(t, 'src/deep', repos, root)).toBe(path.join(dir, 'src', 'deep'));
    expect(resolveFolderToOpen(t, 'src/a.ts', repos, root)).toBe(path.join(dir, 'src'));
    expect(() => resolveFolderToOpen(t, '../x', repos, root)).toThrow(/outside/);
  });
});

import { parentFolder } from '../../src/main/files/folder-target';

describe('chosen folders and going up', () => {
  it('opens a folder the person chose by its handle, and refuses an unknown handle', () => {
    const dir = path.join(root, 'chosen');
    fs.mkdirSync(dir);
    const repos = { getWorkspace: () => null, getSession: () => null };
    const picked = { get: (id: string) => (id === 'h1' ? dir : undefined) };
    expect(resolveFolderTarget({ kind: 'folder', id: 'h1' }, repos, root, picked)).toBe(dir);
    expect(() => resolveFolderTarget({ kind: 'folder', id: dir }, repos, root, picked)).toThrow(/Folder not found/);
    expect(() => resolveFolderTarget({ kind: 'folder', id: 'h1' }, repos, root)).toThrow(/Folder not found/);
  });
  it('finds the folder one level up, and none at the top of the disk', () => {
    expect(parentFolder(path.join(root, 'a', 'b'))).toBe(path.join(root, 'a'));
    expect(parentFolder(path.parse(root).root)).toBeNull();
  });
});
