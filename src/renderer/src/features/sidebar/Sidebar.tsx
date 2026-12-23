import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import {
  CalendarClock,
  ChevronRight,
  ChevronsLeftRight,
  FolderPlus,
  FolderSearch,
  FolderTree,
  GitBranch,
  History,
  MoreHorizontal,
  Plus,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import type {
  AppModule,
  AuthStatus,
  FolderTarget,
  SessionRecord,
  ProjectRecord,
} from '@shared/types';
import { useKoderVersion } from '@renderer/hooks/useKoderVersion';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Input } from '@renderer/components/ui/input';
import { BdiToken } from '@renderer/components/ui/bidi';
import { InlineRename } from '@renderer/components/InlineRename';
import { ProjectSessionTree } from '@renderer/features/code/ProjectSessionTree';
import { cn } from '@renderer/lib/utils';

const AUTOMATION_MODULES: Array<{
  id: 'flows' | 'schedules';
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'flows', icon: GitBranch },
  { id: 'schedules', icon: CalendarClock },
];

export interface SidebarProps {
  /** Folded to the icon rail (remembered by the app). */
  collapsed: boolean;
  onToggleCollapsed: () => void;
  sessionMode: 'chat' | 'code';
  settingsOpen: boolean;
  activeModule: AppModule;
  activeProject: ProjectRecord | null;
  projects: ProjectRecord[];
  authStatus: AuthStatus;
  folderError: string | null;
  sessions: SessionRecord[];
  filteredSessions: SessionRecord[];
  activeSession: SessionRecord | null;
  sessionPageActive: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenSession: (session: SessionRecord) => void;
  onSelectProjectSession: (session: SessionRecord) => void;
  onNewSession: (projectId?: string) => void;
  onDeleteSession: (id: string) => void;
  onRenameSession: (id: string, title: string) => void | Promise<void>;
  onEditProject: (project: ProjectRecord) => void;
  onRemoveProject: (project: ProjectRecord) => void;
  onOpenFolder: (target: FolderTarget) => void;
  onAddProject: () => void;
  onNewProject: () => void;
  onNavigate: (module: AppModule) => void;
  onToggleSettings: () => void;
  onOpenAuth: () => void;
}

/** A Figma-style tooltip beside an icon on the collapsed rail (shown on hover and keyboard focus). */
function RailTip({
  label,
  children,
  show = true,
}: {
  label: string;
  children: ReactNode;
  /** Hidden while the button's own popover is open, so the tip never covers the panel. */
  show?: boolean;
}) {
  return (
    <span className="group/tip relative flex justify-center">
      {children}
      {show && (
        <span
          role="tooltip"
          aria-hidden
          className="pointer-events-none absolute start-full top-1/2 z-50 ms-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-100 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {label}
        </span>
      )}
    </span>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-start">
      {children}
    </div>
  );
}

const ITEM_BASE =
  'flex cursor-pointer items-center rounded-lg text-start text-[13px] font-medium transition-colors';
const ITEM_IDLE = 'text-muted-foreground hover:bg-muted hover:text-foreground';
const ITEM_ACTIVE = 'bg-primary text-primary-foreground shadow-xs';

function NavItem({
  testId,
  icon: Icon,
  label,
  active,
  collapsed,
  onClick,
}: {
  testId: string;
  icon: ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  const button = (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(ITEM_BASE, collapsed ? 'h-9 w-9 justify-center' : 'w-full gap-2.5 px-2.5 py-2', active ? ITEM_ACTIVE : ITEM_IDLE)}
    >
      <Icon className='h-4 w-4 shrink-0' />
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  );
  return collapsed ? <RailTip label={label}>{button}</RailTip> : button;
}

/**
 * The app's sidebar, after the Figma Community "Sidebar" design: a rounded card with the logo and a
 * menu on top, a collapse handle on its inner edge, labelled MAIN / SETTINGS sections, highlighted
 * active rows and a sub-list under its own chevron. Folded, it becomes an icon rail with tooltips;
 * the conversation list opens as a floating panel beside it.
 */
export function Sidebar({
  collapsed,
  onToggleCollapsed,
  sessionMode,
  settingsOpen,
  activeModule,
  activeProject,
  projects,
  authStatus,
  folderError,
  sessions,
  filteredSessions,
  activeSession,
  sessionPageActive,
  searchQuery,
  onSearchChange,
  onOpenSession,
  onSelectProjectSession,
  onNewSession,
  onDeleteSession,
  onRenameSession,
  onEditProject,
  onRemoveProject,
  onOpenFolder,
  onAddProject,
  onNewProject,
  onNavigate,
  onToggleSettings,
  onOpenAuth,
}: SidebarProps) {
  const { t } = useI18n();
  const koderLabel = useKoderVersion();
  const [projectOpen, setProjectOpen] = useState(true);
  const [flyoutOpen, setFlyoutOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const projectRef = useRef<HTMLDivElement>(null);

  // Code keeps its projects (and New project); Chat and Settings list conversations.
  const showProjects = sessionMode === 'code' && !settingsOpen;
  const projectLabel = showProjects ? t.sidebar.projects : t.sidebar.recents;
  const newLabel = showProjects ? t.sidebar.newProject : t.sidebar.newChat;
  const permissionLabel =
    activeProject?.permissionPolicy === 'auto_approve' ? t.common.autoApprove : t.common.ask;
  const accountName = authStatus.connected ? (authStatus.account ?? 'Foldrun Cloud') : 'Foldrun Organization';

  const closePopovers = () => {
    setMenuOpen(false);
    setFlyoutOpen(false);
  };
  const toggleCollapsed = () => {
    closePopovers();
    onToggleCollapsed();
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: Event) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!flyoutOpen) return;
    const onDown = (e: Event) => {
      if (projectRef.current && !projectRef.current.contains(e.target as Node)) setFlyoutOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFlyoutOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [flyoutOpen]);

  const searchInput = (
    <div className="relative">
      <Search className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
      <Input
        dir="auto"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={showProjects ? t.sidebar.searchSessions : t.sidebar.searchChats}
        className="h-8 bg-card ps-8 text-xs"
      />
    </div>
  );

  const projectTree = (
    <ProjectSessionTree
      projects={projects}
      sessions={sessions}
      activeProjectId={activeProject?.id ?? null}
      activeSessionId={sessionPageActive ? (activeSession?.id ?? null) : null}
      searching={searchQuery.trim().length > 0}
      onSelectSession={onSelectProjectSession}
      onNewSession={(wsId) => onNewSession(wsId)}
      onDeleteSession={onDeleteSession}
      onRenameSession={onRenameSession}
      onEditProject={onEditProject}
      onRemoveProject={onRemoveProject}
      onOpenFolder={onOpenFolder}
      onAddProject={onAddProject}
    />
  );

  const sessionList = (
    <div data-testid="session-list" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
      {filteredSessions.length === 0 && (
        <div className="px-2.5 py-2 text-xs text-muted-foreground text-start">{t.sidebar.noChats}</div>
      )}
      {filteredSessions.map((s) => {
        const active = activeSession?.id === s.id && sessionPageActive;
        return (
          <div
            key={s.id}
            className={cn(
              'group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors',
              active
                ? 'bg-primary font-medium text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <InlineRename
              testId={`session-title-${s.id}`}
              value={s.title}
              onRename={(title) => onRenameSession(s.id, title)}
              onOpen={() => onOpenSession(s)}
            />
            <button
              type="button"
              data-testid={`session-folder-${s.id}`}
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
              data-testid={`session-delete-${s.id}`}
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
      })}
    </div>
  );

  const newButton = collapsed ? (
    <RailTip label={newLabel}>
      <button
        type="button"
        data-testid={showProjects ? 'new-project-btn' : 'new-session-btn'}
        aria-label={newLabel}
        onClick={showProjects ? onNewProject : () => onNewSession()}
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs transition-opacity hover:opacity-90"
      >
        {showProjects ? <FolderPlus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </button>
    </RailTip>
  ) : (
    <button
      type="button"
      data-testid={showProjects ? 'new-project-btn' : 'new-session-btn'}
      onClick={showProjects ? onNewProject : () => onNewSession()}
      className="mb-1 flex w-full cursor-pointer items-center gap-2.5 rounded-lg bg-primary px-2 py-2 text-start text-[13px] font-medium text-primary-foreground shadow-xs transition-opacity hover:opacity-90"
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary-foreground/10">
        {showProjects ? <FolderPlus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
      </span>
      <span className="truncate">{newLabel}</span>
    </button>
  );

  // The conversation list: a sub-list under the section chevron when open, a floating panel beside the rail when folded.
  const projectArea = collapsed ? (
    <div ref={projectRef} className="relative flex justify-center">
      <RailTip label={projectLabel} show={!flyoutOpen}>
        <button
          type="button"
          data-testid="sidebar-project-btn"
          aria-label={projectLabel}
          aria-haspopup="dialog"
          aria-expanded={flyoutOpen}
          onClick={() => setFlyoutOpen((v) => !v)}
          className={cn(
            ITEM_BASE,
            'h-9 w-9 justify-center',
            flyoutOpen || sessionPageActive ? ITEM_ACTIVE : ITEM_IDLE,
          )}
        >
          {showProjects ? <FolderTree className="h-4 w-4" /> : <History className="h-4 w-4" />}
        </button>
      </RailTip>
      {flyoutOpen && (
        <div
          data-testid="sidebar-project-flyout"
          role="dialog"
          aria-label={projectLabel}
          className="absolute start-full top-0 z-40 ms-2 flex w-72 flex-col rounded-xl border border-border bg-card p-2 text-foreground shadow-xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {showProjects ? <FolderTree className="h-3.5 w-3.5" /> : <History className="h-3.5 w-3.5" />}
              <span>{projectLabel}</span>
            </span>
            <button
              type="button"
              aria-label={t.common.close}
              onClick={() => setFlyoutOpen(false)}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex min-h-0 flex-col gap-2">
            {searchInput}
            <div className="flex max-h-[60vh] min-h-0 flex-col overflow-y-auto" data-testid="sidebar-flyout-list">
              {showProjects ? projectTree : sessionList}
            </div>
          </div>
        </div>
      )}
    </div>
  ) : (
    <section
      aria-label={projectLabel}
      data-testid="sidebar-section-project"
      className="flex min-h-0 flex-1 flex-col"
    >
      <button
        type="button"
        data-testid="sidebar-project-toggle"
        aria-expanded={projectOpen}
        onClick={() => setProjectOpen((v) => !v)}
        className="mb-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-start text-[10px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        <span className="flex items-center gap-2">
          {showProjects ? <FolderTree className="h-3.5 w-3.5" /> : <History className="h-3.5 w-3.5" />}
          <span>{projectLabel}</span>
        </span>
        <ChevronRight
          className={cn('h-3.5 w-3.5 shrink-0 transition-transform', projectOpen ? 'rotate-90' : 'rtl:rotate-180')}
        />
      </button>
      {projectOpen && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 border-s border-border/70 ps-1.5">
          {searchInput}
          {showProjects ? projectTree : sessionList}
        </div>
      )}
    </section>
  );

  return (
    <div className="flex h-full shrink-0 flex-col bg-zinc-100/70 p-2 dark:bg-black">
      <aside
        id="app-sidebar"
        data-testid="app-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={cn(
          'sidebar-mono relative flex h-full min-h-0 flex-col rounded-2xl border border-border bg-sidebar shadow-sm transition-[width] duration-200',
          collapsed ? 'w-[68px]' : 'w-64',
        )}
      >
        <div className={cn('flex items-center gap-2.5 pb-2 pt-2.5', collapsed ? 'justify-center px-0' : 'px-3')}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground shadow-xs">
            K
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="font-serif-display truncate text-base font-medium tracking-tight text-start">
                {t.appName}
              </div>
              <div className="truncate text-[11px] text-muted-foreground text-start">
                <BdiToken>{koderLabel}</BdiToken>
              </div>
            </div>
          )}
          {!collapsed && (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                data-testid="sidebar-menu-btn"
                aria-label={t.sidebar.more}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  data-testid="sidebar-menu"
                  className="absolute end-0 top-8 z-50 min-w-44 rounded-lg border border-border bg-card p-1 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="sidebar-menu-collapse"
                    onClick={toggleCollapsed}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-start text-xs text-foreground transition-colors hover:bg-muted"
                  >
                    <ChevronsLeftRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{t.sidebar.collapse}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="sidebar-menu-settings"
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleSettings();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-start text-xs text-foreground transition-colors hover:bg-muted"
                  >
                    <SettingsIcon className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{t.sidebar.settings}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          data-testid="sidebar-collapse-btn"
          aria-label={collapsed ? t.sidebar.expand : t.sidebar.collapse}
          aria-expanded={!collapsed}
          onClick={toggleCollapsed}
          className="absolute -end-3 top-[58px] z-30 flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:border-foreground/30 hover:text-foreground"
        >
          <ChevronsLeftRight className="h-3.5 w-3.5" />
        </button>

        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col gap-3',
            collapsed ? 'overflow-visible px-2 pb-2' : 'overflow-y-auto px-2 pb-1',
          )}
        >
          <section
            aria-label={t.sidebar.mainSection}
            data-testid="sidebar-section-main"
            className="flex flex-col gap-0.5"
          >
            {!collapsed && <SectionLabel>{t.sidebar.mainSection}</SectionLabel>}
            {newButton}
            {AUTOMATION_MODULES.map(({ id, icon }) => (
              <NavItem
                key={id}
                testId={`nav-${id}`}
                icon={icon}
                label={t.modules[id]}
                active={!settingsOpen && activeModule === id}
                collapsed={collapsed}
                onClick={() => onNavigate(id)}
              />
            ))}
          </section>

          {projectArea}

          {folderError && (
            <div
              role="alert"
              data-testid="folder-error"
              dir="auto"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-2 py-1.5 text-start text-[11px] text-destructive"
            >
              {folderError}
            </div>
          )}
        </div>

        <footer
          data-testid="sidebar-section-settings"
          className={cn(
            'flex flex-col gap-1.5 border-t border-border/70 pt-2',
            collapsed ? 'items-center px-2 pb-2' : 'px-2 pb-2',
          )}
        >
          {!collapsed && <SectionLabel>{t.sidebar.settingsSection}</SectionLabel>}

          {collapsed ? (
            <RailTip label={permissionLabel}>
              <span
                data-testid="sidebar-permission"
                className="flex h-8 w-8 items-center justify-center text-muted-foreground"
              >
                <ShieldCheck className="h-4 w-4" />
              </span>
            </RailTip>
          ) : (
            <div
              data-testid="sidebar-permission"
              className="flex items-center gap-2 rounded-lg px-2 py-1 text-[11px] text-muted-foreground"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">{permissionLabel}</span>
            </div>
          )}

          {collapsed ? (
            <RailTip label={accountName}>
              <button
                type="button"
                data-testid="auth-status-btn"
                aria-label={accountName}
                onClick={onOpenAuth}
                className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-muted text-foreground transition-colors hover:bg-muted/70"
              >
                {authStatus.connected ? (
                  <UserCheck className="h-4 w-4" />
                ) : (
                  <UserCircle2 className="h-4 w-4" />
                )}
                <span
                  className={cn(
                    'absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full border-2 border-sidebar',
                    authStatus.connected ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-400 dark:bg-zinc-600',
                  )}
                />
              </button>
            </RailTip>
          ) : (
            <button
              type="button"
              data-testid="auth-status-btn"
              onClick={onOpenAuth}
              className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-border bg-card px-3 py-2 text-start transition-colors hover:border-foreground/20 hover:bg-muted/60"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  {authStatus.connected ? (
                    <UserCheck className="h-4 w-4" />
                  ) : (
                    <UserCircle2 className="h-4 w-4" />
                  )}
                  <span
                    className={cn(
                      'absolute -bottom-0.5 end-0 h-2.5 w-2.5 rounded-full border-2 border-card',
                      authStatus.connected ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-400 dark:bg-zinc-600',
                    )}
                  />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">{accountName}</div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {authStatus.connected
                      ? (authStatus.email ?? t.common.connected)
                      : 'Sign in to sync & run flows'}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground rtl:rotate-180" />
            </button>
          )}

          {collapsed ? (
            <RailTip label={t.sidebar.settings}>
              <button
                type="button"
                data-testid="open-settings-btn"
                aria-label={t.sidebar.settings}
                aria-pressed={settingsOpen}
                onClick={onToggleSettings}
                className={cn(
                  ITEM_BASE,
                  'h-9 w-9 justify-center',
                  settingsOpen ? ITEM_ACTIVE : ITEM_IDLE,
                )}
              >
                <SettingsIcon className='h-4 w-4' />
              </button>
            </RailTip>
          ) : (
            <button
              type="button"
              data-testid="open-settings-btn"
              aria-pressed={settingsOpen}
              onClick={onToggleSettings}
              className={cn(ITEM_BASE, 'w-full gap-2.5 px-2.5 py-2', settingsOpen ? ITEM_ACTIVE : ITEM_IDLE)}
            >
              <SettingsIcon className='h-4 w-4 shrink-0' />
              <span className="truncate">{t.sidebar.settings}</span>
            </button>
          )}
        </footer>
      </aside>
    </div>
  );
}
