import fs from 'node:fs';
import path from 'node:path';

export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function normalizeWorkspacePath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    throw new Error('Workspace path cannot be empty');
  }
  return path.resolve(trimmed);
}

export function resolveKoderEntry(options?: {
  envPath?: string;
  resourcesPath?: string;
  cwd?: string;
  homeDir?: string;
}): string {
  const envPath = options?.envPath ?? process.env['KODER_CLI_PATH'];
  if (envPath && fs.existsSync(envPath)) {
    return envPath;
  }

  const resourcesPath = options?.resourcesPath ?? (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resourcesPath) {
    const packagedEntry = path.join(resourcesPath, 'koder', 'bin', 'koder.mjs');
    if (fs.existsSync(packagedEntry)) {
      return packagedEntry;
    }
  }

  const cwd = options?.cwd ?? process.cwd();
  const devBundled = path.join(cwd, 'resources', 'koder', 'bin', 'koder.mjs');
  if (fs.existsSync(devBundled)) {
    return devBundled;
  }

  const homeDir = options?.homeDir ?? process.env['HOME'] ?? '';
  if (homeDir) {
    const globalFoldrun = path.join(
      homeDir,
      '.local',
      'lib',
      'node_modules',
      'foldrun',
      'bin',
      'koder.mjs',
    );
    if (fs.existsSync(globalFoldrun)) {
      return globalFoldrun;
    }
  }

  return 'koder';
}
