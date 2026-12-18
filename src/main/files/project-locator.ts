import fs from 'node:fs';
import path from 'node:path';
import type { WorkspaceLookup } from '../ports/stores';

/** The project's folder on this computer, or null when the project is unknown or its folder is gone. */
export function projectFolder(lookup: WorkspaceLookup, id: string): string | null {
  const ws = lookup.getWorkspace(id);
  return ws && fs.existsSync(ws.localPath) ? ws.localPath : null;
}

/** Like {@link projectFolder}, but a missing folder is an error the screen can show. */
export function requireProjectFolder(lookup: WorkspaceLookup, id: string): string {
  const folder = projectFolder(lookup, id);
  if (!folder) throw new Error('Project folder not found');
  return folder;
}

/** Read a schedule log, only from inside the logs folder. A log that was never written reads as empty. */
export function readLogUnder(logsDir: string, requestedPath: string): string {
  const requested = path.resolve(requestedPath);
  const safeRoot = path.resolve(logsDir);
  if (!requested.startsWith(safeRoot + path.sep)) throw new Error('Disallowed schedule log path');
  return fs.existsSync(requested) ? fs.readFileSync(requested, 'utf8') : '';
}
