import fs from 'node:fs';
import path from 'node:path';
import * as nodePty from 'node-pty';
import type { PtyFactory } from './terminal-manager';

/** node-pty's macOS helper arrives without its execute bit when a package manager unpacks it. */
function ensureHelperExecutable(): void {
  if (process.platform !== 'darwin') return;
  try {
    const root = path.dirname(require.resolve('node-pty/package.json'));
    for (const dir of ['prebuilds/darwin-arm64', 'prebuilds/darwin-x64', 'build/Release']) {
      const helper = path.join(root, dir, 'spawn-helper').replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(helper)) fs.chmodSync(helper, 0o755);
    }
  } catch {
    // not found: spawning will say so
  }
}

/** The real pseudo-terminal, from node-pty (MIT). Windows uses ConPTY, macOS the system pty. */
export const spawnWithNodePty: PtyFactory = (file, args, options) => {
  ensureHelperExecutable();
  const pty = nodePty.spawn(file, args, {
    name: 'xterm-256color',
    cwd: options.cwd,
    env: options.env as Record<string, string>,
    cols: options.cols,
    rows: options.rows,
  });
  return {
    pid: pty.pid,
    onData: (l) => void pty.onData(l),
    onExit: (l) => void pty.onExit(l),
    write: (d) => pty.write(d),
    resize: (c, r) => {
      try {
        pty.resize(c, r);
      } catch {
        // the process already ended
      }
    },
    kill: () => pty.kill(),
  };
};
