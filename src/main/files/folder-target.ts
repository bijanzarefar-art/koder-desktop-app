import fs from 'node:fs';
import path from 'node:path';
import type { FolderTarget } from '../../shared/types';
import { resolveInside } from './browse';
import type { PickedFolders } from './folder-registry';
import type { SessionStore, WorkspaceLookup } from '../ports/stores';

/**
 * The folder a project or a conversation works in. The renderer names the project or conversation, never a path,
 * so it cannot ask the app to open an arbitrary folder. A chat with no project works in the shared chat folder.
 */
export function resolveFolderTarget(
  target: FolderTarget,
  repos: WorkspaceLookup & Pick<SessionStore, 'getSession'>,
  chatDir: string,
  picked?: PickedFolders,
): string {
  let dir: string;
  if (target.kind === 'folder') {
    const chosen = picked?.get(target.id);
    if (!chosen) throw new Error('Folder not found');
    dir = chosen;
  } else if (target.kind === 'workspace') {
    const ws = repos.getWorkspace(target.id);
    if (!ws) throw new Error('Project not found');
    dir = ws.localPath;
  } else {
    const session = repos.getSession(target.id);
    if (!session) throw new Error('Conversation not found');
    const ws = session.workspaceId ? repos.getWorkspace(session.workspaceId) : null;
    dir = ws ? ws.localPath : chatDir;
    if (!ws) fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error('The folder no longer exists');
  return dir;
}

/** The folder to show in the file manager: the target's folder, or for a path inside it, that folder (a file's own folder). */
export function resolveFolderToOpen(
  target: FolderTarget,
  rel: string,
  repos: WorkspaceLookup & Pick<SessionStore, 'getSession'>,
  chatDir: string,
  picked?: PickedFolders,
): string {
  const root = resolveFolderTarget(target, repos, chatDir, picked);
  if (!rel) return root;
  const inside = resolveInside(root, rel);
  return fs.statSync(inside).isDirectory() ? inside : path.dirname(inside);
}

/** The folder one level up, or null at the top of the disk. */
export function parentFolder(dir: string): string | null {
  const up = path.dirname(dir);
  return up === dir ? null : up;
}
