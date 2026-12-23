import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { buildKoderArgs } from '../koder/permission-gate';
import { resolveKoderEntry } from '../koder/paths';
import { resolveResources } from '../../shared/resources';
import type { SettingsReader, ProjectLookup } from '../ports/stores';

/** The little of a pseudo-terminal this app needs; node-pty provides it, a test fakes it. */
export interface PtyLike {
  readonly pid: number;
  onData(listener: (data: string) => void): void;
  onExit(listener: (exit: { exitCode: number }) => void): void;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
}

export type PtyFactory = (
  file: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv; cols: number; rows: number },
) => PtyLike;

export interface TerminalDeps {
  repos: SettingsReader & ProjectLookup;
  spawn: PtyFactory;
  getToken: () => string | null;
  /** Called with a process id when it starts and when it ends, so quitting the app can stop it. */
  track: (pid: number, alive: boolean) => void;
  killTree: (pid: number) => Promise<void>;
  onData: (id: string, data: string) => void;
  onExit: (id: string, code: number | null) => void;
  /** Where koder works when there is no project: the same folder the chat uses. */
  defaultDir: string;
  entry?: () => string;
  /** `process.platform`; a test sets it. */
  platform?: NodeJS.Platform;
  /** The command interpreter on Windows (`%ComSpec%`). */
  shell?: string;
  maxOpen?: number;
}

const clampSize = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(Number.isFinite(n) ? n : lo)));

/**
 * What to start: the bundled entry runs on the app's own Node. A plain `koder` found on PATH is a `.cmd` file
 * on Windows, which a pseudo-terminal cannot start by itself, so it goes through the command interpreter.
 */
export function launchCommand(entry: string, args: string[], platform: NodeJS.Platform, shell: string): { file: string; args: string[] } {
  if (entry !== 'koder') return { file: process.execPath, args: [entry, ...args] };
  return platform === 'win32' ? { file: shell, args: ['/d', '/c', 'koder', ...args] } : { file: 'koder', args };
}

/** koder's own interactive session in a project's folder, so `/model`, `/status`, `/theme` and the rest work. */
export class TerminalManager {
  private readonly open = new Map<string, PtyLike>();

  constructor(private readonly deps: TerminalDeps) {}

  count(): number {
    return this.open.size;
  }

  start(input: { projectId: string | null; cols: number; rows: number }): { id: string; cwd: string } {
    const max = this.deps.maxOpen ?? 4;
    if (this.open.size >= max) throw new Error('Too many terminals are open');
    const ws = input.projectId ? this.deps.repos.getProject(input.projectId) : null;
    if (input.projectId && (!ws || !fs.existsSync(ws.localPath))) throw new Error('Project folder not found');
    const cwd = ws ? ws.localPath : this.deps.defaultDir;
    if (!ws) fs.mkdirSync(cwd, { recursive: true });

    const settings = this.deps.repos.getAppSettings();
    const args = buildKoderArgs({
      projectPath: cwd,
      mode: ws?.defaultMode ?? 'local',
      permissionPolicy: ws?.permissionPolicy ?? 'ask',
      resourcePreset: resolveResources(ws?.resourcePreset, settings),
      localOnly: ws?.localOnly ?? false,
      cloudProject: ws?.cloudProject ?? settings.defaultCloudProject ?? null,
      interactive: true,
    });

    const token = this.deps.getToken();
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      FOLDRUN_URL: settings.serverUrl,
      ...(token ? { FOLDRUN_TOKEN: token } : {}),
    };
    const entry = (this.deps.entry ?? resolveKoderEntry)();
    const { file, args: fileArgs } = launchCommand(entry, args, this.deps.platform ?? process.platform, this.deps.shell ?? process.env['ComSpec'] ?? 'cmd.exe');

    const pty = this.deps.spawn(file, fileArgs, {
      cwd,
      env,
      cols: clampSize(input.cols, 20, 500),
      rows: clampSize(input.rows, 5, 200),
    });
    const id = randomUUID();
    this.open.set(id, pty);
    this.deps.track(pty.pid, true);
    pty.onData((data) => this.deps.onData(id, data));
    pty.onExit(({ exitCode }) => {
      if (!this.open.delete(id)) return; // close() ended it and reports that itself
      this.deps.track(pty.pid, false);
      this.deps.onExit(id, exitCode);
    });
    return { id, cwd };
  }

  write(id: string, data: string): void {
    this.open.get(id)?.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    this.open.get(id)?.resize(clampSize(cols, 20, 500), clampSize(rows, 5, 200));
  }

  async close(id: string): Promise<void> {
    const pty = this.open.get(id);
    if (!pty) return;
    this.open.delete(id);
    this.deps.track(pty.pid, false);
    try {
      await this.deps.killTree(pty.pid);
    } finally {
      this.deps.onExit(id, null);
    }
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.open.keys()].map((id) => this.close(id)));
  }
}
