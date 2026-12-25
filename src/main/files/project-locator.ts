import fs from 'node:fs';
import path from 'node:path';
import type { ProjectLookup } from '../ports/stores';

/** The project's folder on this computer, or null when the project is unknown or its folder is gone. */
export function projectFolder(lookup: ProjectLookup, id: string): string | null {
  const ws = lookup.getProject(id);
  return ws && fs.existsSync(ws.localPath) ? ws.localPath : null;
}

/** Like {@link projectFolder}, but a missing folder is an error the screen can show. */
export function requireProjectFolder(lookup: ProjectLookup, id: string): string {
  const folder = projectFolder(lookup, id);
  if (!folder) throw new Error('Project folder not found');
  return folder;
}

/** Read a schedule log, only from inside the logs folder. A log that was never written reads as empty. */
export function readLogUnder(logsDir: string, requestedPath: string): string {
  const requested = path.resolve(requestedPath);
  const safeRoot = path.resolve(logsDir);
  if (!requested.startsWith(safeRoot + path.sep)) throw new Error('Disallowed schedule log path');
  if (!fs.existsSync(requested)) return '';
  // Again on the real location: a symbolic link in the logs folder must not lead out of it.
  const real = fs.realpathSync(requested);
  if (!real.startsWith(fs.realpathSync(safeRoot) + path.sep)) throw new Error('Disallowed schedule log path');
  return fs.readFileSync(real, 'utf8');
}
