#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { patchKoderDir } from './patch-koder.mjs';

const PINNED_VERSION = '61.1.1';
const root = process.cwd();
const destDir = path.join(root, 'resources', 'koder');

function resolveSourceDir() {
  const candidates = [
    process.env.FOLDRUN_SOURCE_DIR,
    path.join(os.homedir(), '.local', 'lib', 'node_modules', 'foldrun'),
    '/usr/local/lib/node_modules/foldrun',
    '/opt/homebrew/lib/node_modules/foldrun',
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'bin', 'koder.mjs'))) {
      return dir;
    }
  }
  return null;
}

const sourceDir = resolveSourceDir();
if (!sourceDir) {
  console.error(
    'Unable to locate installed foldrun/koder package. Set FOLDRUN_SOURCE_DIR or install foldrun@' +
      PINNED_VERSION,
  );
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(path.join(sourceDir, 'package.json'), 'utf8'));
if (pkg.version !== PINNED_VERSION && process.env.ALLOW_UNPINNED_KODER !== '1') {
  console.error(
    `Expected foldrun@${PINNED_VERSION}, found ${pkg.version}. Pass ALLOW_UNPINNED_KODER=1 to override.`,
  );
  process.exit(1);
}

fs.rmSync(destDir, { recursive: true, force: true });
fs.mkdirSync(destDir, { recursive: true });

for (const item of ['bin', 'src', 'node_modules', 'package.json', 'README.md', 'LICENSE']) {
  const srcItem = path.join(sourceDir, item);
  if (fs.existsSync(srcItem)) {
    fs.cpSync(srcItem, path.join(destDir, item), {
      recursive: true,
      dereference: true,
    });
  }
}

const entry = path.join(destDir, 'bin', 'koder.mjs');
if (!fs.existsSync(entry)) {
  console.error(`Bundled koder entry missing at ${entry}`);
  process.exit(1);
}

// Koder Desktop's one patch on koder: a scripted (chat) turn may call bash_outside when the app
// sets KODER_DESKTOP_OUTSIDE=1 (the project's "commands outside the sandbox in chat" setting).
const patched = patchKoderDir(destDir);
const check = spawnSync(process.execPath, ['--check', patched.file], { encoding: 'utf8' });
if (check.status !== 0) {
  console.error(`Patched koder does not parse: ${check.stderr || check.stdout}`);
  process.exit(1);
}

console.log(
  `Bundled koder (foldrun ${pkg.version}) into ${destDir}${patched.changed ? ' (patched for outside-sandbox commands)' : ''}`,
);
