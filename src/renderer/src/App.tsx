import { useEffect, useState } from 'react';
import { Code2, MessageSquare } from 'lucide-react';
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
import { ChatView, type AppSlashCommand } from './features/chat/ChatView';
import {
  readAssistantDefault,
  readBudget,
  readSidebarCollapsed,
  writeAssistantDefault,
  writeBudget,
  writeSidebarCollapsed,
} from './lib/preferences';
import { useSessions } from './hooks/useSessions';
import { useWorkspaces } from './hooks/useWorkspaces';
import { CodeView } from './features/code/CodeView';
import { AuthModal } from './features/auth/AuthModal';
import { BudgetBar, StatusChip } from './features/status/StatusChip';
import { SettingsView, type SettingsSection } from './features/settings/SettingsView';
import { Sidebar } from './features/sidebar/Sidebar';
import { CommandPalette } from './features/palette/CommandPalette';
import { exportChatMarkdown, exportFileName, type PaletteItem } from './lib/comforts';
import { ProjectSetupModal } from './features/workspaces/ProjectSetupModal';
import { FlowsInboxView } from './features/flows/FlowsInboxView';
import { SchedulesView } from './features/schedules/SchedulesView';
import { cn } from './lib/utils';
import { useApi } from './api/ApiContext';
import { ConfirmDialog } from './components/ConfirmDialog';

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
  // The Figma-style sidebar remembers whether it is folded to its icon rail.
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => readSidebarCollapsed());
  const toggleSidebar = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    writeSidebarCollapsed(next);
  };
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
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapsed={toggleSidebar}
        sessionMode={sessionMode}
        settingsOpen={settingsOpen}
        activeModule={activeModule}
        activeWorkspace={activeWorkspace}
        workspaces={workspaces}
        authStatus={authStatus}
        folderError={folderError}
        sessions={sessions}
        filteredSessions={filteredSessions}
        activeSession={activeSession}
        sessionPageActive={sessionPageActive}
        searchQuery={sess.searchQuery}
        onSearchChange={sess.search}
        onOpenSession={(s) => {
          setSettingsOpen(false);
          sess.setActiveSessionId(s.id);
          if (activeModule !== 'chat' && activeModule !== 'code') {
            goToModule(s.mode === 'code' ? 'code' : 'chat');
          }
        }}
        onSelectProjectSession={(picked) => {
          setSettingsOpen(false);
          if (picked.workspaceId) ws.selectWorkspace(picked.workspaceId);
          sess.setActiveSessionId(picked.id);
        }}
        onNewSession={(workspaceId) => {
          goToModule(workspaceId ? 'code' : sessionMode);
          void sess.createSession(assistantDefault, workspaceId);
        }}
        onDeleteSession={(id) => setPendingRemoval({ kind: 'session', id })}
        onRenameSession={sess.renameSession}
        onEditProject={(w) => setProjectModal({ open: true, editing: w })}
        onRemoveProject={(w) => setPendingRemoval({ kind: 'project', id: w.id, name: w.name })}
        onOpenFolder={(target) => void openFolder(target)}
        onAddProject={() => setProjectModal({ open: true, editing: null })}
        onNewProject={() => setProjectModal({ open: true, editing: null })}
        onNavigate={goToModule}
        onToggleSettings={() => (settingsOpen ? setSettingsOpen(false) : openSettings('general'))}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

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
