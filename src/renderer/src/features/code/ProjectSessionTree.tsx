import { useState } from 'react';
import { ChevronDown, ChevronRight, FolderOpen, FolderSearch, Pencil, Plus, Trash2 } from 'lucide-react';
import { InlineRename } from '@renderer/components/InlineRename';
import type { FolderTarget, SessionRecord, WorkspaceRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { cn } from '@renderer/lib/utils';

/** Sidebar of Code mode: every project with its own sessions underneath. */
export function groupCodeSessions(workspaces: WorkspaceRecord[], sessions: SessionRecord[]) {
  const code = sessions.filter((s) => s.mode === 'code');
  const known = new Set(workspaces.map((w) => w.id));
  return {
    byProject: workspaces.map((w) => ({ workspace: w, sessions: code.filter((s) => s.workspaceId === w.id) })),
    // Sessions that belong to no project (or to one that was removed) stay reachable.
    loose: code.filter((s) => !s.workspaceId || !known.has(s.workspaceId)),
  };
}

export function ProjectSessionTree({
  workspaces,
  sessions,
  activeWorkspaceId,
  activeSessionId,
  searching,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  onRenameSession,
  onEditProject,
  onRemoveProject,
  onOpenFolder,
  onAddProject,
}: {
  workspaces: WorkspaceRecord[];
  sessions: SessionRecord[];
  activeWorkspaceId: string | null;
  activeSessionId: string | null;
  /** A search is on: projects with no match are hidden. */
  searching: boolean;
  onSelectSession: (session: SessionRecord) => void;
  onNewSession: (workspaceId: string) => void;
  onDeleteSession: (id: string) => void;
  onRenameSession: (id: string, title: string) => void | Promise<void>;
  onEditProject: (workspace: WorkspaceRecord) => void;
  onRemoveProject: (workspace: WorkspaceRecord) => void;
  onOpenFolder: (target: FolderTarget) => void;
  onAddProject: () => void;
}) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const { byProject, loose } = groupCodeSessions(workspaces, sessions);
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const row = (s: SessionRecord) => {
    const active = activeSessionId === s.id;
    return (
      <div
        key={s.id}
        data-testid={`code-session-${s.id}`}
        className={cn(
          'group ms-5 flex items-center justify-between gap-1 rounded-lg px-2 py-1 text-xs transition-colors',
          active
            ? 'bg-primary font-medium text-primary-foreground shadow-xs'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )}
      >
        <InlineRename testId={`code-session-title-${s.id}`} value={s.title} onOpen={() => onSelectSession(s)} onRename={(title) => onRenameSession(s.id, title)} />
        <button
          type="button"
          data-testid={`code-session-folder-${s.id}`}
          aria-label={t.sidebar.openFolder}
          title={t.sidebar.openFolder}
          onClick={() => onOpenFolder({ kind: 'session', id: s.id })}
          className={cn(
            'cursor-pointer opacity-0 focus-visible:opacity-100 group-hover:opacity-100',
            active
              ? 'text-primary-foreground/70 hover:text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <FolderSearch className="h-3 w-3" />
        </button>
        <button
          type="button"
          data-testid={`code-session-delete-${s.id}`}
          aria-label={t.common.delete}
          onClick={() => onDeleteSession(s.id)}
          className={cn(
            'cursor-pointer opacity-0 hover:text-destructive group-hover:opacity-100',
            active ? 'text-primary-foreground/70' : 'text-muted-foreground',
          )}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    );
  };

  return (
    <div data-testid="project-tree" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
      {workspaces.length === 0 && (
        <div className="px-2.5 py-2 text-xs text-muted-foreground text-start">{t.sidebar.noProjects}</div>
      )}
      {byProject
        .filter(({ sessions: list }) => !searching || list.length > 0)
        .map(({ workspace: w, sessions: list }) => {
          const open = !collapsed.has(w.id);
          return (
            <div key={w.id} data-testid={`project-${w.id}`}>
              <div
                className={cn(
                  'group flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs',
                  activeWorkspaceId === w.id ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                <button
                  type="button"
                  data-testid={`project-toggle-${w.id}`}
                  aria-expanded={open}
                  onClick={() => toggle(w.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-start cursor-pointer hover:text-foreground"
                >
                  {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" />}
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-foreground" />
                  <span dir="auto" className="truncate">{w.name}</span>
                </button>
                <button
                  type="button"
                  data-testid={`project-edit-${w.id}`}
                  aria-label={t.sidebar.editProject}
                  title={t.sidebar.editProject}
                  onClick={() => onEditProject(w)}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  data-testid={`project-folder-${w.id}`}
                  aria-label={t.sidebar.openFolder}
                  title={t.sidebar.openFolder}
                  onClick={() => onOpenFolder({ kind: 'workspace', id: w.id })}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <FolderSearch className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  data-testid={`project-remove-${w.id}`}
                  aria-label={t.sidebar.removeProject}
                  title={t.sidebar.removeProject}
                  onClick={() => onRemoveProject(w)}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 hover:bg-muted hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  data-testid={`project-new-${w.id}`}
                  aria-label={t.sidebar.newSessionIn.replace('{project}', w.name)}
                  title={t.sidebar.newSessionIn.replace('{project}', w.name)}
                  onClick={() => onNewSession(w.id)}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {open && (list.length === 0 ? (
                <div className="ms-5 px-2 py-1 text-[11px] text-muted-foreground text-start">{t.sidebar.noSessions}</div>
              ) : (
                list.map(row)
              ))}
            </div>
          );
        })}
      {loose.length > 0 && (
        <div data-testid="project-none">
          <div className="px-1.5 py-1 text-xs text-muted-foreground text-start">{t.sidebar.noProjectGroup}</div>
          {loose.map(row)}
        </div>
      )}
      <button
        type="button"
        data-testid="add-project-btn"
        onClick={onAddProject}
        className="mt-1 flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-start text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>{t.sidebar.addProject}</span>
      </button>
    </div>
  );
}
