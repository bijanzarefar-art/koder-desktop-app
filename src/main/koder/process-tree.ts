import { execFile, spawn, type ChildProcess } from 'node:child_process';

export class ProcessTreeManager {
  private readonly activePids = new Set<number>();

  register(pid: number | undefined): void {
    if (typeof pid === 'number' && pid > 0) {
      this.activePids.add(pid);
    }
  }

  unregister(pid: number | undefined): void {
    if (typeof pid === 'number') {
      this.activePids.delete(pid);
    }
  }

  listActivePids(): number[] {
    return [...this.activePids];
  }

  hasActive(): boolean {
    return this.activePids.size > 0;
  }

  spawnDetachedGroup(
    command: string,
    args: string[],
    options: {
      cwd: string;
      env: NodeJS.ProcessEnv;
    },
  ): ChildProcess {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
      windowsHide: true,
    });
    // Whole characters: one split across two chunks (Persian, emoji) would break its JSON line.
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    // Without a listener a missing command would end the app. `close` still follows, so the caller settles as for any
    // failed run; the reason reaches it as stderr text.
    child.on('error', (err) => child.stderr.emit('data', `Could not run ${command}: ${err.message}\n`));
    child.stdin.on('error', () => undefined);
    this.register(child.pid);
    child.once('exit', () => {
      this.unregister(child.pid);
    });
    return child;
  }

  async killProcessTree(pid: number | undefined): Promise<void> {
    if (!pid || pid <= 0) return;
    this.unregister(pid);

    if (process.platform === 'win32') {
      await new Promise<void>((resolve) => {
        execFile('taskkill', ['/PID', String(pid), '/T', '/F'], () => resolve());
      });
      return;
    }

    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        return;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
    try {
      process.kill(-pid, 0);
      process.kill(-pid, 'SIGKILL');
    } catch {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // already exited
      }
    }
  }

  async killAll(): Promise<void> {
    const pids = [...this.activePids];
    await Promise.all(pids.map((pid) => this.killProcessTree(pid)));
  }
}
