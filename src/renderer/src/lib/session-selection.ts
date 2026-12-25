import type { SessionRecord, ProjectRecord } from '@shared/types';

export type SessionKind = 'chat' | 'code';

/** The conversations a page lists: its own kind, and in Code only the open project's (plus ones with no project). */
export function sessionsForPage(
  sessions: SessionRecord[],
  kind: SessionKind,
  project: ProjectRecord | null,
): SessionRecord[] {
  return sessions.filter((s) => {
    if (s.mode !== kind) return false;
    if (kind === 'code' && project) return s.projectId === project.id || s.projectId === null;
    return true;
  });
}

/** The conversation on screen: the chosen one if this page lists it, else the first. */
export function pickActiveSession(listed: SessionRecord[], activeId: string | null): SessionRecord | null {
  return listed.find((s) => s.id === activeId) ?? listed[0] ?? null;
}

/** The project whose folder the terminal opens in: the same one the open conversation works in. */
export function terminalProjectId(session: SessionRecord | null, activeProject: ProjectRecord | null): string | null {
  return session ? session.projectId : (activeProject?.id ?? null);
}

/** What the file explorer shows: the open conversation's folder, else the open project's, else nothing. */
export function explorerTarget(
  session: SessionRecord | null,
  activeProject: ProjectRecord | null,
): { kind: 'project' | 'session'; id: string } | null {
  if (session) return { kind: 'session', id: session.id };
  return activeProject ? { kind: 'project', id: activeProject.id } : null;
}
