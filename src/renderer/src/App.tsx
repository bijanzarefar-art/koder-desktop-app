import { useEffect, useState } from 'react';
import {
  CalendarClock,
  ChevronRight,
  Code2,
  FolderPlus,
  GitBranch,
  MessageSquare,
  Plus,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  FolderSearch,
  Trash2,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import type {
  AppLocale,
  AppModule,
  AuthStatus,
  FolderTarget,
  SkillSummary,
  StatusSnapshot,
  ThemeMode,
  WorkspaceRecord,
} from '@shared/types';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { ThemeProvider, useTheme } from './theme/ThemeContext';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { BdiToken } from './components/ui/bidi';
import { ChatView, type AppSlashCommand } from './features/chat/ChatView';
import { readAssistantDefault, readBudget, writeAssistantDefault, writeBudget } from './lib/preferences';
import { useSessions } from './hooks/useSessions';
import { useWorkspaces } from './hooks/useWorkspaces';
import { CodeView } from './features/code/CodeView';
import { AuthModal } from './features/auth/AuthModal';
import { BudgetBar, StatusChip } from './features/status/StatusChip';
import { SettingsView, type SettingsSection } from './features/settings/SettingsView';
import { InlineRename } from './components/InlineRename';
import { ProjectSessionTree } from './features/code/ProjectSessionTree';
import { CommandPalette } from './features/palette/CommandPalette';
import { exportChatMarkdown, exportFileName, type PaletteItem } from './lib/comforts';
import { ProjectSetupModal } from './features/workspaces/ProjectSetupModal';
import { FlowsInboxView } from './features/flows/FlowsInboxView';
import { SchedulesView } from './features/schedules/SchedulesView';
import { cn } from './lib/utils';
import { useApi } from './api/ApiContext';
import { ConfirmDialog } from './components/ConfirmDialog';

const AUTOMATION_MODULES: Array<{
  id: 'flows' | 'schedules';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'flows', icon: GitBranch },
  { id: 'schedules', icon: CalendarClock },
];

export function AppShell({ initialModule = 'chat' }: { initialModule?: AppModule }) {
  const api = useApi();
  const { dir, t, setLocale } = useI18n();
  const { setTheme } = useTheme();
  // Connectors and Skills live in Settings; the rest of the modules are pages.
  const initialInSettings = initialModule === 'connectors' || initialModule === 'skills';
  const [activeModule, setActiveModule] = useState<AppModule>(
    initialInSettings ? 'chat' : initialModule,
  );
  // Which conversations the sidebar lists (Chat or Code). The top tabs set it; looking at Flows or
  // Schedules keeps it, so those pages stay inside the workspace the person came from.
  const [sessionMode, setSessionMode] = useState<'chat' | 'code'>(
    initialModule === 'code' ? 'code' : 'chat',
  );
  const [settingsOpen, setSettingsOpen] = useState(initialInSettings);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>(
    initialModule === 'skills' ? 'skills' : initialModule === 'connectors' ? 'connectors' : 'general',
  );
  const [assistantDefault, setAssistantDefaultState] = useState<boolean>(() => readAssistantDefault());
  const [projectModal, setProjectModal] = useState<{
    open: boolean;
    editing: WorkspaceRecord | null;
  }>({ open: false, editing: null });
  // What the person asked to remove, until they answer the question.
  const [pendingRemoval, setPendingRemoval] = useState<{ kind: 'project' | 'session'; id: string; name?: string } | null>(null);
  const [folderError, setFolderError] = useState<string | null>(null);
  const openFolder = async (target: FolderTarget) => {
    if (!api) return;
    try {
      await api.folders.open(target);
      setFolderError(null);
    } catch (e) {
      setFolderError(e instanceof Error ? e.message : String(e));
    }
  };
  const confirmRemoval = () => {
    const p = pendingRemoval;
    setPendingRemoval(null);
    if (!p) return;
    if (p.kind === 'project') void ws.deleteWorkspace(p.id);
    else void sess.deleteSession(p.id);
  };
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    connected: false,
    serverUrl: 'https://api.foldrun.io',
  });
  const [skillsTick, setSkillsTick] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [status, setStatus] = useState<StatusSnapshot | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const ws = useWorkspaces();
  const { workspaces, activeWorkspace } = ws;
  const sess = useSessions({
    activeModule: sessionMode,
    activeWorkspace,
    selectWorkspace: ws.selectWorkspace,
    assistantDefault,
    onOpenSession: () => setSettingsOpen(false),
  });
  const { sessions, filteredSessions, activeSession, diffDrawerOpen } = sess;

  const setAssistantDefault = (value: boolean) => {
    setAssistantDefaultState(value);
    writeAssistantDefault(value);
  };

  const goToModule = (module: AppModule) => {
    setSettingsOpen(false);
    setActiveModule(module);
    if (module === 'chat' || module === 'code') setSessionMode(module);
  };

  const openSettings = (section: SettingsSection = 'general') => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };

  const handleAppCommand = (command: AppSlashCommand) => {
    if (command === 'new') void sess.createSession(assistantDefault);
    else if (command.startsWith('settings:')) openSettings(command.slice('settings:'.length) as SettingsSection);
    else openSettings('general');
  };

  useEffect(() => {
    if (!api) return;

    void api.app
      .getSettings()
      .then((settings) => {
        if (settings?.locale) setLocale(settings.locale);
        if (settings?.theme) setTheme(settings.theme);
      })
      .catch(() => undefined);

    void api.auth
      .getStatus()
      .then(setAuthStatus)
      .catch(() => undefined);

    void api.status.get().then(setStatus).catch(() => undefined);
    const storedBudget = readBudget();
    if (storedBudget) void api.status.setBudget(storedBudget).then(setStatus).catch(() => undefined);
    const unsubStatus = api.events.onStatus(setStatus);
    const unsubAuth = api.events.onAuthRequired(() => {
      setAuthStatus((prev) => ({ ...prev, connected: false }));
      setAuthModalOpen(true);
    });

    return () => {
      unsubAuth();
      unsubStatus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void api?.skills
      .list(activeWorkspace?.id ?? null)
      .then(setSkills)
      .catch(() => undefined);
  }, [activeWorkspace?.id, skillsTick, api]);

  // Cmd+K (Ctrl+K on Windows) opens the command palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const exportActiveChat = () => {
    if (!activeSession) return;
    const md = exportChatMarkdown(activeSession, sess.messagesBySession[activeSession.id] ?? []);
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName(activeSession);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRunCheck = async (workspacePath: string) => {
    if (!api) return;
    const res = await api.workspaces.runCheck(workspacePath);
    setStatusNotice(res.ok ? 'koder check: OK' : res.output);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const sessionPageActive = !settingsOpen && (activeModule === 'chat' || activeModule === 'code');
  const headerTitle = settingsOpen ? t.settings.title : t.modules[activeModule];

  const chatProps = {
    activeSession,
    messages: sess.activeMessages,
    liveState: sess.activeLive,
    skills,
    workspaces,
    activeWorkspace,
    assistantMode: assistantDefault,
    onAssistantModeChange: setAssistantDefault,
    onSelectWorkspace: ws.selectWorkspace,
    onOpenFolder: ws.openFolder,
    onNewProject: () => setProjectModal({ open: true, editing: null }),
    onEditProject: (ws: WorkspaceRecord) => setProjectModal({ open: true, editing: ws }),
    onUpdateWorkspace: ws.updateWorkspace,
    onDeleteWorkspace: ws.deleteWorkspace,
    onRunCheck: handleRunCheck,
    onAppCommand: handleAppCommand,
    onSendMessage: sess.sendMessage,
    onCancelTurn: sess.cancelTurn,
    onResumeSession: sess.resumeSession,
  };

  const navButton = (
    id: AppModule,
    Icon: React.ComponentType<{ className?: string }>,
  ) => {
    const isActive = !settingsOpen && activeModule === id;
    return (
      <button
        key={id}
        type="button"
        data-testid={`nav-${id}`}
        onClick={() => goToModule(id)}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-start cursor-pointer',
          isActive
            ? 'bg-accent text-foreground'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )}
      >
        <Icon className={cn('h-4 w-4 shrink-0', isActive && 'text-primary')} />
        <span className="truncate">{t.modules[id]}</span>
      </button>
    );
  };

  const paletteItems: PaletteItem[] = [
    { id: 'new-chat', label: t.palette.newChat, group: t.palette.actions, run: () => void sess.createSession(assistantDefault) },
    ...(activeSession ? [{ id: 'export', label: t.palette.exportChat, group: t.palette.actions, keywords: 'download save markdown', run: exportActiveChat }] : []),
    { id: 'go-chat', label: t.palette.goChat, group: t.palette.actions, run: () => goToModule('chat') },
    { id: 'go-code', label: t.palette.goCode, group: t.palette.actions, run: () => goToModule('code') },
    ...(['general', 'models', 'files', 'agents', 'evals', 'deploy', 'vault', 'team', 'gallery', 'projects', 'connectors', 'skills', 'account'] as SettingsSection[]).map(
      (id): PaletteItem => ({ id: `page-${id}`, label: t.settings[id], group: t.palette.pages, keywords: id, run: () => openSettings(id) }),
    ),
    ...workspaces.map((w): PaletteItem => ({ id: `ws-${w.id}`, label: w.name, group: t.palette.projects, run: () => ws.selectWorkspace(w.id) })),
    ...sessions.slice(0, 30).map((s): PaletteItem => ({
      id: `chat-${s.id}`,
      label: s.title || s.id,
      group: t.palette.chats,
      run: () => {
        goToModule(s.mode === 'code' ? 'code' : 'chat');
        sess.setActiveSessionId(s.id);
      },
    })),
  ];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground" dir={dir}>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={paletteItems} />
      <aside
        data-testid="app-sidebar"
        className="flex w-64 shrink-0 flex-col border-e border-border bg-sidebar p-3"
      >
        <div className="mb-3 flex items-center gap-2.5 px-1.5 pt-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground shadow-xs">
            K
          </div>
          <div className="min-w-0">
            <div className="font-serif-display truncate text-base font-medium tracking-tight text-start">
              {t.appName}
            </div>
            <div className="truncate text-[11px] text-muted-foreground text-start">
              <BdiToken>koder 61.1.1</BdiToken>
            </div>
          </div>
        </div>

        {sessionMode === 'code' && !settingsOpen ? (
          <Button
            type="button"
            variant="outline"
            data-testid="new-project-btn"
            onClick={() => setProjectModal({ open: true, editing: null })}
            className="mb-3 w-full justify-start"
          >
            <FolderPlus className="h-4 w-4 text-primary" />
            <span>{t.sidebar.newProject}</span>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            data-testid="new-session-btn"
            onClick={() => {
              goToModule(sessionMode);
              void sess.createSession(assistantDefault);
            }}
            className="mb-3 w-full justify-start"
          >
            <Plus className="h-4 w-4 text-primary" />
            <span>{t.sidebar.newChat}</span>
          </Button>
        )}

        <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-start">
          {t.sidebar.automation}
        </div>
        <nav aria-label="Automation" className="mb-3 flex flex-col gap-0.5">
          {AUTOMATION_MODULES.map(({ id, icon }) => navButton(id, icon))}
        </nav>

        <div className="mb-1 flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span>{sessionMode === 'code' && !settingsOpen ? t.sidebar.projects : t.sidebar.recents}</span>
        </div>
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            dir="auto"
            value={sess.searchQuery}
            onChange={(e) => sess.search(e.target.value)}
            placeholder={sessionMode === 'code' && !settingsOpen ? t.sidebar.searchSessions : t.sidebar.searchChats}
            className="h-8 bg-card ps-8 text-xs"
          />
        </div>
        {sessionMode === 'code' && !settingsOpen ? (
          <ProjectSessionTree
            workspaces={workspaces}
            sessions={sessions}
            activeWorkspaceId={activeWorkspace?.id ?? null}
            activeSessionId={sessionPageActive ? (activeSession?.id ?? null) : null}
            searching={sess.searchQuery.trim().length > 0}
            onSelectSession={(picked) => {
              setSettingsOpen(false);
              if (picked.workspaceId) ws.selectWorkspace(picked.workspaceId);
              sess.setActiveSessionId(picked.id);
            }}
            onNewSession={(wsId) => {
              goToModule('code');
              void sess.createSession(assistantDefault, wsId);
            }}
            onDeleteSession={(id) => setPendingRemoval({ kind: 'session', id })}
            onRenameSession={sess.renameSession}
            onEditProject={(w) => setProjectModal({ open: true, editing: w })}
            onRemoveProject={(w) => setPendingRemoval({ kind: 'project', id: w.id, name: w.name })}
            onOpenFolder={(target) => void openFolder(target)}
            onAddProject={() => setProjectModal({ open: true, editing: null })}
          />
        ) : (
        <div data-testid="session-list" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
          {filteredSessions.length === 0 && (
            <div className="px-2.5 py-2 text-xs text-muted-foreground text-start">
              {t.sidebar.noChats}
            </div>
          )}
          {filteredSessions.map((s) => (
            <div
              key={s.id}
              className={cn(
                'group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors',
                activeSession?.id === s.id && sessionPageActive
                  ? 'bg-accent font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <InlineRename
                testId={`session-title-${s.id}`}
                value={s.title}
                onRename={(title) => sess.renameSession(s.id, title)}
                onOpen={() => {
                  setSettingsOpen(false);
                  sess.setActiveSessionId(s.id);
                  if (activeModule !== 'chat' && activeModule !== 'code') {
                    goToModule(s.mode === 'code' ? 'code' : 'chat');
                  }
                }}
              />
              <button
                type="button"
                data-testid={`session-folder-${s.id}`}
                aria-label={t.sidebar.openFolder}
                title={t.sidebar.openFolder}
                onClick={() => void openFolder({ kind: 'session', id: s.id })}
                className="cursor-pointer text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
              >
                <FolderSearch className="h-3 w-3" />
              </button>
              <button
                type="button"
                data-testid={`session-delete-${s.id}`}
                aria-label={t.common.delete}
                onClick={() => setPendingRemoval({ kind: 'session', id: s.id })}
                className="cursor-pointer text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
        )}

        {folderError && (
          <div role="alert" data-testid="folder-error" dir="auto" className="mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2 py-1.5 text-start text-[11px] text-destructive">
            {folderError}
          </div>
        )}
        <div className="mt-2 space-y-2 border-t border-border pt-3">
          <div className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            <span>
              {activeWorkspace?.permissionPolicy === 'auto_approve'
                ? t.common.autoApprove
                : t.common.ask}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="auth-status-btn"
              onClick={() => setAuthModalOpen(true)}
              className="flex min-w-0 flex-1 items-center justify-between gap-2.5 rounded-xl border border-border bg-card px-3 py-2 text-start hover:border-primary/40 hover:bg-accent/50 cursor-pointer"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  {authStatus.connected ? (
                    <UserCheck className="h-4 w-4 text-primary" />
                  ) : (
                    <UserCircle2 className="h-4 w-4" />
                  )}
                  <span
                    className={cn(
                      'absolute -bottom-0.5 end-0 h-2.5 w-2.5 rounded-full border-2 border-card',
                      authStatus.connected ? 'bg-emerald-500' : 'bg-zinc-400',
                    )}
                  />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {authStatus.connected ? (authStatus.account ?? 'Foldrun Cloud') : 'Foldrun Account'}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {authStatus.connected
                      ? (authStatus.email ?? t.common.connected)
                      : 'Sign in to sync & run flows'}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground rtl:rotate-180" />
            </button>
            <Button
              type="button"
              variant={settingsOpen ? 'secondary' : 'outline'}
              size="icon"
              data-testid="open-settings-btn"
              aria-label={t.sidebar.settings}
              title={t.sidebar.settings}
              onClick={() => (settingsOpen ? setSettingsOpen(false) : openSettings('general'))}
              className="h-12 w-10 shrink-0 rounded-xl"
            >
              <SettingsIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <header className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="font-serif-display truncate text-base font-medium text-start">
              {headerTitle}
            </h1>
            {statusNotice && (
              <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                {statusNotice}
              </span>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Primary mode switcher"
            className="inline-flex items-center rounded-xl bg-muted p-1"
          >
            {(['chat', 'code'] as const).map((mod) => {
              const Icon = mod === 'chat' ? MessageSquare : Code2;
              const onAutomation = activeModule === 'flows' || activeModule === 'schedules';
              const selected = !settingsOpen && (activeModule === mod || (onAutomation && sessionMode === mod));
              return (
                <button
                  key={mod}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`mode-switch-${mod}`}
                  onClick={() => goToModule(mod)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                    selected
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.modules[mod]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end">
            {status && (
              <StatusChip
                status={status}
                sessions={sessions}
                onOpenSession={(id) => {
                  setSettingsOpen(false);
                  sess.setActiveSessionId(id);
                }}
                onBudgetChange={(usd) => {
                  writeBudget(usd);
                  void api?.status.setBudget(usd).then(setStatus);
                }}
              />
            )}
          </div>
        </header>
        {status && <BudgetBar status={status} />}

        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {settingsOpen && (
            <SettingsView
              section={settingsSection}
              onSectionChange={setSettingsSection}
              onClose={() => setSettingsOpen(false)}
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              authStatus={authStatus}
              assistantDefault={assistantDefault}
              onAssistantDefaultChange={setAssistantDefault}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSkillsChanged={() => setSkillsTick((n) => n + 1)}
              onNewProject={() => setProjectModal({ open: true, editing: null })}
              onEditProject={(ws) => setProjectModal({ open: true, editing: ws })}
              onUpdateWorkspace={ws.updateWorkspace}
              onDeleteWorkspace={ws.deleteWorkspace}
              onRunCheck={handleRunCheck}
            />
          )}

          {!settingsOpen && activeModule === 'chat' && <ChatView mode="chat" {...chatProps} />}

          {!settingsOpen && activeModule === 'code' && (
            <CodeView
              {...chatProps}
              pendingDiff={sess.activePendingDiff}
              diffDrawerOpen={diffDrawerOpen}
              onOpenDiffDrawer={() => sess.setDiffDrawerOpen(true)}
              onCloseDiffDrawer={() => sess.setDiffDrawerOpen(false)}
              onApproveDiff={sess.approveDiff}
              onRejectDiff={sess.rejectDiff}
            />
          )}

          {!settingsOpen && activeModule === 'flows' && (
            <FlowsInboxView
              cloudWorkspaceName={activeWorkspace?.cloudWorkspace ?? activeWorkspace?.name ?? null}
              connected={authStatus.connected}
            />
          )}

          {!settingsOpen && activeModule === 'schedules' && (
            <SchedulesView workspaces={workspaces} connected={authStatus.connected} />
          )}
        </main>
      </div>

      <AuthModal
        open={authModalOpen}
        onOpenChange={setAuthModalOpen}
        authStatus={authStatus}
        onAuthChanged={setAuthStatus}
      />

      <ConfirmDialog
        open={pendingRemoval !== null}
        title={pendingRemoval?.kind === 'project' ? t.sidebar.removeProjectTitle.replace('{name}', pendingRemoval.name ?? '') : t.sidebar.deleteChatTitle}
        body={pendingRemoval?.kind === 'project' ? t.sidebar.removeProjectBody : t.sidebar.deleteChatBody}
        confirmLabel={pendingRemoval?.kind === 'project' ? t.sidebar.removeProject : t.common.delete}
        cancelLabel={t.sidebar.keep}
        onConfirm={confirmRemoval}
        onCancel={() => setPendingRemoval(null)}
      />

      <ProjectSetupModal
        open={projectModal.open}
        onOpenChange={(open) => setProjectModal((prev) => ({ ...prev, open }))}
        connected={authStatus.connected}
        editingWorkspace={projectModal.editing}
        onCreateProject={ws.createWorkspace}
        onUpdateProject={ws.updateWorkspace}
      />
    </div>
  );
}

export function App({
  initialLocale = 'en',
  initialTheme = 'light',
  initialModule = 'chat',
}: {
  initialLocale?: AppLocale;
  initialTheme?: ThemeMode;
  initialModule?: AppModule;
}) {
  return (
    <ThemeProvider initialTheme={initialTheme}>
      <I18nProvider initialLocale={initialLocale}>
        <AppShell initialModule={initialModule} />
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
