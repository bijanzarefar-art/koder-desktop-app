import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildKoderArgs } from '../../src/main/koder/permission-gate';
import { TerminalManager, type PtyLike } from '../../src/main/terminal/terminal-manager';
import type { AppSettings, ProjectRecord } from '../../src/shared/types';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function setup(over: Partial<ProjectRecord> = {}, token: string | null = 'tok-123') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'term-'));
  dirs.push(dir);
  const ws = { id: 'w', localPath: dir, defaultMode: 'local', permissionPolicy: 'ask', resourcePreset: 'default', localOnly: false, cloudProject: 'test', ...over } as ProjectRecord;
  const settings = { serverUrl: 'https://api.example.test', defaultResources: 'balanced', resourceProfiles: [] } as unknown as AppSettings;
  const ptys: Array<PtyLike & { emit: (d: string) => void; exit: (c: number) => void; calls: { file: string; args: string[]; env: NodeJS.ProcessEnv; cwd: string; cols: number; rows: number }; written: string[] }> = [];
  let nextPid = 100;
  const events: string[] = [];
  const tracked: Array<[number, boolean]> = [];
  const mgr = new TerminalManager({
    repos: { getProject: (id) => (id === 'w' ? ws : null), getAppSettings: () => settings },
    spawn: (file, args, o) => {
      let data: (d: string) => void = () => {};
      let exit: (e: { exitCode: number }) => void = () => {};
      const p = { pid: nextPid++, written: [] as string[], calls: { file, args, ...o }, onData: (l: (d: string) => void) => (data = l), onExit: (l: (e: { exitCode: number }) => void) => (exit = l), write(d: string) { this.written.push(d); }, resize: vi.fn(), kill: vi.fn(), emit: (d: string) => data(d), exit: (c: number) => exit({ exitCode: c }) };
      ptys.push(p as never);
      return p as never;
    },
    getToken: () => token,
    track: (pid, alive) => tracked.push([pid, alive]),
    killTree: vi.fn(async () => undefined),
    onData: (_id, d) => events.push(`data:${d}`),
    onExit: (_id, c) => events.push(`exit:${c}`),
    defaultDir: path.join(dir, 'chat-project'),
    entry: () => 'koder',
    maxOpen: 2,
  });
  return { mgr, ptys, events, tracked, dir, ws };
}

describe('TerminalManager', () => {
  it('starts koder interactively in the project folder, with the token only in the environment', () => {
    const { mgr, ptys, dir } = setup();
    mgr.start({ projectId: 'w', cols: 100, rows: 30 });
    const c = ptys[0].calls;
    expect(c.file).toBe('koder');
    expect(c.cwd).toBe(dir);
    expect(c.args).toContain('--local');
    expect(c.args).toContain('--to');
    expect(c.args).not.toContain('--yes'); // Ask stays the default
    expect(c.args.join(' ')).not.toMatch(/stream-json|tok-123/);
    expect(c.env['FOLDRUN_TOKEN']).toBe('tok-123');
    expect(c.env['TERM']).toBe('xterm-256color');
    expect([c.cols, c.rows]).toEqual([100, 30]);
  });

  it('opens in the project folder and says so; with no project it uses the chat folder the app works in', () => {
    const { mgr, ptys, dir } = setup();
    expect(mgr.start({ projectId: 'w', cols: 80, rows: 24 }).cwd).toBe(dir);
    const none = mgr.start({ projectId: null, cols: 80, rows: 24 });
    expect(none.cwd).toBe(path.join(dir, 'chat-project'));
    expect(fs.existsSync(none.cwd)).toBe(true);
    expect(ptys[1].calls.cwd).toBe(none.cwd);
    expect(ptys[1].calls.args[0]).toBe(none.cwd);
    expect(ptys[1].calls.args).not.toContain('--yes');
  });

  it('passes --yes only for an explicit auto-approve project', () => {
    const { mgr, ptys } = setup({ permissionPolicy: 'auto_approve' });
    mgr.start({ projectId: 'w', cols: 80, rows: 24 });
    expect(ptys[0].calls.args).toContain('--yes');
  });

  it('relays typing and output, resizes within limits, and tracks the process', async () => {
    const { mgr, ptys, events, tracked } = setup();
    const { id } = mgr.start({ projectId: 'w', cols: 80, rows: 24 });
    mgr.write(id, '/model\r');
    expect(ptys[0].written).toEqual(['/model\r']);
    ptys[0].emit('hello');
    expect(events).toContain('data:hello');
    mgr.resize(id, 5, 9999);
    expect(ptys[0].resize).toHaveBeenCalledWith(20, 200);
    expect(tracked).toEqual([[100, true]]);
    ptys[0].exit(0);
    expect(events).toContain('exit:0');
    expect(tracked).toContainEqual([100, false]);
    expect(mgr.count()).toBe(0);
    mgr.write(id, 'x'); // a finished terminal ignores input
    expect(ptys[0].written).toHaveLength(1);
  });

  it('refuses unknown projects, missing folders and too many terminals', () => {
    const { mgr } = setup();
    expect(() => mgr.start({ projectId: 'nope', cols: 80, rows: 24 })).toThrow('Project folder not found');
    const gone = setup({ localPath: '/definitely/not/here' });
    expect(() => gone.mgr.start({ projectId: 'w', cols: 80, rows: 24 })).toThrow('Project folder not found');
    mgr.start({ projectId: 'w', cols: 80, rows: 24 });
    mgr.start({ projectId: 'w', cols: 80, rows: 24 });
    expect(() => mgr.start({ projectId: 'w', cols: 80, rows: 24 })).toThrow('Too many');
  });

  it('closing kills the whole process tree once and reports the end', async () => {
    const { mgr, ptys, events, tracked } = setup();
    const { id } = mgr.start({ projectId: 'w', cols: 80, rows: 24 });
    const closing = mgr.close(id);
    ptys[0].exit(143); // the killed process ends too
    await closing;
    expect(events).toEqual(['exit:null']);
    expect(tracked).toContainEqual([100, false]);
    await mgr.close(id); // already closed: nothing happens
    expect(mgr.count()).toBe(0);
  });
});

describe('buildKoderArgs interactive', () => {
  it('leaves out the stream flags for the terminal and keeps them for chat', () => {
    const base = { projectPath: '/p', mode: 'local' as const, permissionPolicy: 'ask' as const, resourcePreset: 'balanced', localOnly: false };
    expect(buildKoderArgs({ ...base, interactive: true })).toEqual(['/p', '--local']);
    expect(buildKoderArgs(base)).toContain('stream-json');
  });
});

import { launchCommand } from '../../src/main/terminal/terminal-manager';

describe('launchCommand (Windows and elsewhere)', () => {
  const args = ['C:\\Users\\علی\\my project', '--local'];
  it('runs the bundled entry on the app’s own Node, whatever the system', () => {
    for (const platform of ['win32', 'darwin', 'linux'] as const) {
      const c = launchCommand('C:\\app\\resources\\koder\\bin\\koder.mjs', args, platform, 'cmd.exe');
      expect(c.file).toBe(process.execPath);
      expect(c.args).toEqual(['C:\\app\\resources\\koder\\bin\\koder.mjs', ...args]);
    }
  });
  it('goes through cmd.exe for a koder found on PATH on Windows (it is a .cmd file there)', () => {
    expect(launchCommand('koder', args, 'win32', 'C:\\Windows\\System32\\cmd.exe')).toEqual({
      file: 'C:\\Windows\\System32\\cmd.exe',
      args: ['/d', '/c', 'koder', ...args],
    });
    expect(launchCommand('koder', args, 'darwin', 'cmd.exe')).toEqual({ file: 'koder', args });
  });
});
