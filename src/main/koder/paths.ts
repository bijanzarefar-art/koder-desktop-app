import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export { normalizeLineEndings } from './diff-compute';

export function normalizeProjectPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    throw new Error('Project path cannot be empty');
  }
  return path.resolve(trimmed);
}

function realPath(p: string): string {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

/** Whether `dir` is the user's home folder, the one holding foldrun's sign-in (~/.foldrun).
 *  koder's sandbox refuses to run there, so the app must not start a turn in it. */
export function isHomeDirectory(dir: string, homeDir: string = os.homedir()): boolean {
  return realPath(dir) === realPath(homeDir);
}

export const HOME_PROJECT_CODE_ERROR =
  "koder can't run in your home folder: it holds foldrun's sign-in (~/.foldrun). " +
  'Pick or create a project folder instead — for example ~/koder — and select it as the project.';

export const HOME_PROJECT_ERROR =
  "Your home folder can't be used as a project: it holds foldrun's sign-in (~/.foldrun). " +
  'Choose or create a project folder instead, for example ~/koder.';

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

/** The version of the koder at `entry` (its package.json), or null when it cannot be read. */
export function koderVersion(entry: string = resolveKoderEntry()): string | null {
  if (!path.isAbsolute(entry)) return null; // a plain `koder` from PATH: no folder to read
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(path.dirname(entry), '..', 'package.json'), 'utf8')) as { version?: unknown };
    return typeof pkg.version === 'string' ? pkg.version : null;
  } catch {
    return null;
  }
}
