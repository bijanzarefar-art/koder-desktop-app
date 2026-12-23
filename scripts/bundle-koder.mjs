#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { patchKoderDir } from './patch-koder.mjs';

const root = process.cwd();
const destDir = path.join(root, 'resources', 'koder');

// The release locked in vendor/koder/package-lock.json, or another package folder to try out.
const sourceDir = process.env.FOLDRUN_SOURCE_DIR || path.join(root, 'vendor', 'koder', 'node_modules', 'foldrun');
if (!fs.existsSync(path.join(sourceDir, 'bin', 'koder.mjs'))) {
  console.error(`No foldrun package at ${sourceDir}. Run pnpm bundle:koder, which installs the locked one first.`);
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(path.join(sourceDir, 'package.json'), 'utf8'));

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

// A local install puts foldrun's dependencies beside it; a global one keeps them inside it, copied above.
if (!fs.existsSync(path.join(destDir, 'node_modules'))) {
  const modules = path.dirname(sourceDir);
  for (const name of fs.readdirSync(modules)) {
    if (name.startsWith('.') || name === path.basename(sourceDir)) continue;
    fs.cpSync(path.join(modules, name), path.join(destDir, 'node_modules', name), { recursive: true, dereference: true });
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
for (const file of patched.files) {
  const check = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (check.status !== 0) {
    console.error(`Patched koder does not parse: ${file}\n${check.stderr || check.stdout}`);
    process.exit(1);
  }
}

console.log(
  `Bundled koder (foldrun ${pkg.version}) into ${destDir}${patched.changed ? ` (patched ${patched.files.length} files)` : ''}`,
);
