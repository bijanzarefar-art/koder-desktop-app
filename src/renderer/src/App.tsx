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
  Trash2,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import type {
  AppLocale,
  AppModule,
  AuthStatus,
  CreateWorkspaceInput,
  MessageRecord,
  PendingDiffBundle,
  PermissionPolicy,
  RendererStreamPacket,
  ResourcePreset,
  SessionRecord,
  SkillSummary,
  StatusSnapshot,
  ThemeMode,
  ToolEventRecord,
  WorkspaceMode,
  WorkspaceRecord,
} from '@shared/types';
import { useCallback, useMemo } from 'react';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { ThemeProvider, useTheme } from './theme/ThemeContext';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { BdiToken } from './components/ui/bidi';
import { ChatView, type AppSlashCommand, type LiveStreamState } from './features/chat/ChatView';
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

const AUTOMATION_MODULES: Array<{
  id: 'flows' | 'schedules';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'flows', icon: GitBranch },
  { id: 'schedules', icon: CalendarClock },
];

const ASSISTANT_DEFAULT_KEY = 'koder.assistantDefault';

const EMPTY_LIVE: LiveStreamState = {
  streaming: false,
  liveText: '',
  liveTools: [],
};

export function AppShell({ initialModule = 'chat' }: { initialModule?: AppModule }) {
  const { dir, t, setLocale } = useI18n();
  const { setTheme } = useTheme();
  // Connectors and Skills live in Settings; the rest of the modules are pages.
  const initialInSettings = initialModule === 'connectors' || initialModule === 'skills';
  const [activeModule, setActiveModule] = useState<AppModule>(
    initialInSettings ? 'chat' : initialModule,
  );
  const [settingsOpen, setSettingsOpen] = useState(initialInSettings);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>(
    initialModule === 'skills' ? 'skills' : initialModule === 'connectors' ? 'connectors' : 'general',
  );
  const [assistantDefault, setAssistantDefaultState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ASSISTANT_DEFAULT_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [projectModal, setProjectModal] = useState<{
    open: boolean;
    editing: WorkspaceRecord | null;
  }>({ open: false, editing: null });
  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messagesBySession, setMessagesBySession] = useState<Record<string, MessageRecord[]>>({});
  const [liveBySession, setLiveBySession] = useState<Record<string, LiveStreamState>>({});
  const [pendingDiffBySession, setPendingDiffBySession] = useState<
    Record<string, PendingDiffBundle>
  >({});
  const [diffDrawerOpen, setDiffDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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

  const setAssistantDefault = (value: boolean) => {
    setAssistantDefaultState(value);
    try {
      window.localStorage.setItem(ASSISTANT_DEFAULT_KEY, value ? '1' : '0');
    } catch {
      // storage unavailable: keep the in-memory value
    }
  };

  const goToModule = (module: AppModule) => {
    setSettingsOpen(false);
    setActiveModule(module);
  };

  const openSettings = (section: SettingsSection = 'general') => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };

  const handleAppCommand = (command: AppSlashCommand) => {
    if (command === 'new') void handleCreateSession(assistantDefault);
    else if (command.startsWith('settings:')) openSettings(command.slice('settings:'.length) as SettingsSection);
    else openSettings('general');
  };

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId],
  );

  const filteredSessions = useMemo(() => {
    const mode = activeModule === 'code' ? 'code' : 'chat';
    return sessions.filter((s) => {
      if (s.mode !== mode) return false;
      if (mode === 'code' && activeWorkspace) {
        return s.workspaceId === activeWorkspace.id || s.workspaceId === null;
      }
      return true;
    });
  }, [sessions, activeModule, activeWorkspace]);

  const activeSession = useMemo(
    () =>
      filteredSessions.find((s) => s.id === activeSessionId) ?? filteredSessions[0] ?? null,
    [filteredSessions, activeSessionId],
  );

  const refreshSessions = useCallback(async (query = '') => {
    if (!window.koderApi) return;
    const list = query.trim()
      ? await window.koderApi.sessions.search(query)
      : await window.koderApi.sessions.list(null);
    setSessions(list);
  }, []);

  const refreshMessages = useCallback(async (sessionId: string) => {
    if (!window.koderApi) return;
    const msgs = await window.koderApi.sessions.getMessages(sessionId);
    setMessagesBySession((prev) => ({ ...prev, [sessionId]: msgs }));
    const diff = await window.koderApi.sessions.getPendingDiff(sessionId);
    if (diff) {
      setPendingDiffBySession((prev) => ({ ...prev, [sessionId]: diff }));
    }
  }, []);

  useEffect(() => {
    const api = window.koderApi;
    if (!api) return;

    void api.app
      .getSettings()
      .then((settings) => {
        if (settings?.locale) setLocale(settings.locale);
        if (settings?.theme) setTheme(settings.theme);
      })
      .catch(() => undefined);

    void api.workspaces
      .list()
      .then((ws) => {
        setWorkspaces(ws);
        if (ws.length > 0) setActiveWorkspaceId(ws[0].id);
      })
      .catch(() => undefined);

    void refreshSessions('');

    void api.auth
      .getStatus()
      .then(setAuthStatus)
      .catch(() => undefined);

    const unsubStream = api.events.onStream((packet: RendererStreamPacket) => {
      const { sessionId, event } = packet;
      setLiveBySession((prev) => {
        const current = prev[sessionId] ?? { streaming: true, liveText: '', liveTools: [] };
        if (event.type === 'message') {
          return {
            ...prev,
            [sessionId]: {
              ...current,
              streaming: true,
              liveText: current.liveText ? `${current.liveText}\n\n${event.text}` : event.text,
            },
          };
        }
        if (event.type === 'tool_call') {
          const nextTool: ToolEventRecord = {
            id: event.call ?? `${event.tool}-${Date.now()}`,
            callId: event.call,
            tool: event.tool,
            agent: event.agent,
            subagent: event.subagent,
            status: 'running',
            timestamp: event.t ?? new Date().toISOString(),
            inputPreview: event.input ? JSON.stringify(event.input).slice(0, 200) : undefined,
          };
          return {
            ...prev,
            [sessionId]: {
              ...current,
              streaming: true,
              liveTools: [...current.liveTools, nextTool],
            },
          };
        }
        if (event.type === 'tool_result') {
          const updatedTools = current.liveTools.map((tool) =>
            (event.call && tool.callId === event.call) ||
            (tool.tool === event.tool && tool.status === 'running')
              ? {
                  ...tool,
                  status: (event.error ? 'error' : 'completed') as ToolEventRecord['status'],
                  ms: event.ms,
                }
              : tool,
          );
          return {
            ...prev,
            [sessionId]: { ...current, streaming: true, liveTools: updatedTools },
          };
        }
        if (event.type === 'result') {
          return {
            ...prev,
            [sessionId]: { streaming: false, liveText: '', liveTools: [] },
          };
        }
        return prev;
      });

      if (event.type === 'result') {
        void refreshMessages(sessionId);
        void refreshSessions(searchQuery);
      }
    });

    const unsubDiff = api.events.onDiffReady((bundle) => {
      setPendingDiffBySession((prev) => ({ ...prev, [bundle.sessionId]: bundle }));
      setDiffDrawerOpen(true);
    });

    void api.status.get().then(setStatus).catch(() => undefined);
    const storedBudget = Number(localStorage.getItem('koder.budgetUsd'));
    if (storedBudget > 0) void api.status.setBudget(storedBudget).then(setStatus).catch(() => undefined);
    const unsubStatus = api.events.onStatus(setStatus);
    const unsubOpen = api.events.onOpenSession((id) => {
      setSettingsOpen(false);
      setActiveSessionId(id);
    });

    const unsubAuth = api.events.onAuthRequired(() => {
      setAuthStatus((prev) => ({ ...prev, connected: false }));
      setAuthModalOpen(true);
    });

    return () => {
      unsubStream();
      unsubDiff();
      unsubAuth();
      unsubStatus();
      unsubOpen();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void window.koderApi?.skills
      .list(activeWorkspace?.id ?? null)
      .then(setSkills)
      .catch(() => undefined);
  }, [activeWorkspace?.id, skillsTick]);

  useEffect(() => {
    if (activeSession?.id) {
      void refreshMessages(activeSession.id);
    }
  }, [activeSession?.id, refreshMessages]);

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    void refreshSessions(q);
  };

  const handleCreateWorkspace = async (input: CreateWorkspaceInput) => {
    if (!window.koderApi) return;
    const created = await window.koderApi.workspaces.create(input);
    setWorkspaces((prev) => [created, ...prev.filter((w) => w.id !== created.id)]);
    setActiveWorkspaceId(created.id);
  };

  const handleOpenFolder = async () => {
    if (!window.koderApi) return;
    const folder = await window.koderApi.workspaces.pickFolder();
    if (!folder) return;
    const name = folder.split(/[/\\]/).filter(Boolean).pop() ?? folder;
    await handleCreateWorkspace({ name, localPath: folder });
  };

  const handleUpdateWorkspace = async (patch: {
    id: string;
    name?: string;
    cloudWorkspace?: string | null;
    defaultMode?: WorkspaceMode;
    permissionPolicy?: PermissionPolicy;
    resourcePreset?: ResourcePreset;
    pinned?: boolean;
  }) => {
    if (!window.koderApi) return;
    const updated = await window.koderApi.workspaces.update(patch);
    setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
  };

  const handleDeleteWorkspace = async (id: string) => {
    if (!window.koderApi) return;
    await window.koderApi.workspaces.delete(id);
    setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    if (activeWorkspaceId === id) {
      setActiveWorkspaceId(null);
    }
  };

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
    const md = exportChatMarkdown(activeSession, messagesBySession[activeSession.id] ?? []);
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName(activeSession);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCreateSession = async (assistantMode: boolean, workspaceId?: string) => {
    const mode = activeModule === 'code' ? 'code' : 'chat';
    if (!window.koderApi) return;
    if (workspaceId) setActiveWorkspaceId(workspaceId);
    const created = await window.koderApi.sessions.create({
      workspaceId: workspaceId ?? activeWorkspace?.id ?? null,
      mode,
      title: `${mode === 'code' ? 'Code' : 'Chat'} · ${new Date().toLocaleTimeString()}`,
      assistantMode,
    });
    setSessions((prev) => [created, ...prev]);
    setActiveSessionId(created.id);
  };

  const handleRenameSession = async (id: string, title: string) => {
    if (!window.koderApi) return;
    const updated = await window.koderApi.sessions.rename({ id, title });
    setSessions((prev) => prev.map((x) => (x.id === id ? { ...x, title: updated.title } : x)));
  };

  const handleDeleteSession = async (id: string) => {
    if (!window.koderApi) return;
    await window.koderApi.sessions.delete(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) setActiveSessionId(null);
  };

  const handleSendMessage = async (text: string, attachments?: string[]) => {
    if (!window.koderApi) return;
    let targetSession = activeSession;
    if (!targetSession) {
      const mode = activeModule === 'code' ? 'code' : 'chat';
      targetSession = await window.koderApi.sessions.create({
        workspaceId: activeWorkspace?.id ?? null,
        mode,
        title: text.slice(0, 48),
        assistantMode: assistantDefault,
      });
      setSessions((prev) => [targetSession!, ...prev]);
      setActiveSessionId(targetSession.id);
    }
    setLiveBySession((prev) => ({
      ...prev,
      [targetSession!.id]: { streaming: true, liveText: '', liveTools: [] },
    }));
    await window.koderApi.sessions.sendMessage({
      sessionId: targetSession.id,
      text,
      attachments,
    });
    await refreshMessages(targetSession.id);
  };

  const handleCancelTurn = async () => {
    if (!activeSession || !window.koderApi) return;
    await window.koderApi.sessions.cancelTurn(activeSession.id);
  };

  const handleResumeSession = async (id: string) => {
    if (!window.koderApi) return;
    const updated = await window.koderApi.sessions.resume(id);
    setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const handleApproveDiff = async (sessionId: string) => {
    if (!window.koderApi) return;
    await window.koderApi.sessions.approveDiff(sessionId);
    setPendingDiffBySession((prev) => {
      const copy = { ...prev };
      delete copy[sessionId];
      return copy;
    });
    setDiffDrawerOpen(false);
  };

  const handleRejectDiff = async (sessionId: string) => {
    if (!window.koderApi) return;
    await window.koderApi.sessions.rejectDiff(sessionId);
    setPendingDiffBySession((prev) => {
      const copy = { ...prev };
      delete copy[sessionId];
      return copy;
    });
    setDiffDrawerOpen(false);
  };

  const handleRunCheck = async (workspacePath: string) => {
    if (!window.koderApi) return;
    const res = await window.koderApi.workspaces.runCheck(workspacePath);
    setStatusNotice(res.ok ? 'koder check: OK' : res.output);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const activeMessages = activeSession ? (messagesBySession[activeSession.id] ?? []) : [];
  const activeLive = activeSession ? (liveBySession[activeSession.id] ?? EMPTY_LIVE) : EMPTY_LIVE;
  const activePendingDiff = activeSession ? (pendingDiffBySession[activeSession.id] ?? null) : null;

  const sessionPageActive = !settingsOpen && (activeModule === 'chat' || activeModule === 'code');
  const headerTitle = settingsOpen ? t.settings.title : t.modules[activeModule];

  const chatProps = {
    activeSession,
    messages: activeMessages,
    liveState: activeLive,
    skills,
    workspaces,
    activeWorkspace,
    assistantMode: assistantDefault,
    onAssistantModeChange: setAssistantDefault,
    onSelectWorkspace: setActiveWorkspaceId,
    onOpenFolder: handleOpenFolder,
    onNewProject: () => setProjectModal({ open: true, editing: null }),
    onEditProject: (ws: WorkspaceRecord) => setProjectModal({ open: true, editing: ws }),
    onUpdateWorkspace: handleUpdateWorkspace,
    onDeleteWorkspace: handleDeleteWorkspace,
    onRunCheck: handleRunCheck,
    onAppCommand: handleAppCommand,
    onSendMessage: handleSendMessage,
    onCancelTurn: handleCancelTurn,
    onResumeSession: handleResumeSession,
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
    { id: 'new-chat', label: t.palette.newChat, group: t.palette.actions, run: () => void handleCreateSession(assistantDefault) },
    ...(activeSession ? [{ id: 'export', label: t.palette.exportChat, group: t.palette.actions, keywords: 'download save markdown', run: exportActiveChat }] : []),
    { id: 'go-chat', label: t.palette.goChat, group: t.palette.actions, run: () => goToModule('chat') },
    { id: 'go-code', label: t.palette.goCode, group: t.palette.actions, run: () => goToModule('code') },
    ...(['general', 'models', 'files', 'agents', 'evals', 'deploy', 'vault', 'team', 'gallery', 'projects', 'connectors', 'skills', 'account'] as SettingsSection[]).map(
      (id): PaletteItem => ({ id: `page-${id}`, label: t.settings[id], group: t.palette.pages, keywords: id, run: () => openSettings(id) }),
    ),
    ...workspaces.map((w): PaletteItem => ({ id: `ws-${w.id}`, label: w.name, group: t.palette.projects, run: () => setActiveWorkspaceId(w.id) })),
    ...sessions.slice(0, 30).map((s): PaletteItem => ({
      id: `chat-${s.id}`,
      label: s.title || s.id,
      group: t.palette.chats,
      run: () => {
        setSettingsOpen(false);
        setActiveModule(s.mode === 'code' ? 'code' : 'chat');
        setActiveSessionId(s.id);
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

        {activeModule === 'code' && !settingsOpen ? (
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
              goToModule(activeModule === 'code' ? 'code' : 'chat');
              void handleCreateSession(assistantDefault);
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
          <span>{activeModule === 'code' && !settingsOpen ? t.sidebar.projects : t.sidebar.recents}</span>
        </div>
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            dir="auto"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder={activeModule === 'code' && !settingsOpen ? t.sidebar.searchSessions : t.sidebar.searchChats}
            className="h-8 bg-card ps-8 text-xs"
          />
        </div>
        {activeModule === 'code' && !settingsOpen ? (
          <ProjectSessionTree
            workspaces={workspaces}
            sessions={sessions}
            activeWorkspaceId={activeWorkspace?.id ?? null}
            activeSessionId={sessionPageActive ? (activeSession?.id ?? null) : null}
            searching={searchQuery.trim().length > 0}
            onSelectSession={(sess) => {
              setSettingsOpen(false);
              if (sess.workspaceId) setActiveWorkspaceId(sess.workspaceId);
              setActiveSessionId(sess.id);
            }}
            onNewSession={(wsId) => {
              goToModule('code');
              void handleCreateSession(assistantDefault, wsId);
            }}
            onDeleteSession={(id) => void handleDeleteSession(id)}
            onRenameSession={handleRenameSession}
            onEditProject={(w) => setProjectModal({ open: true, editing: w })}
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
                onRename={(title) => handleRenameSession(s.id, title)}
                onOpen={() => {
                  setSettingsOpen(false);
                  setActiveSessionId(s.id);
                  if (activeModule !== 'chat' && activeModule !== 'code') {
                    setActiveModule(s.mode === 'code' ? 'code' : 'chat');
                  }
                }}
              />
              <button
                type="button"
                aria-label={t.common.delete}
                onClick={() => void handleDeleteSession(s.id)}
                className="cursor-pointer text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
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
              const selected = !settingsOpen && activeModule === mod;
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
                  setActiveSessionId(id);
                }}
                onBudgetChange={(usd) => {
                  if (usd === null) localStorage.removeItem('koder.budgetUsd');
                  else localStorage.setItem('koder.budgetUsd', String(usd));
                  void window.koderApi?.status.setBudget(usd).then(setStatus);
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
              onUpdateWorkspace={handleUpdateWorkspace}
              onDeleteWorkspace={handleDeleteWorkspace}
              onRunCheck={handleRunCheck}
            />
          )}

          {!settingsOpen && activeModule === 'chat' && <ChatView mode="chat" {...chatProps} />}

          {!settingsOpen && activeModule === 'code' && (
            <CodeView
              {...chatProps}
              pendingDiff={activePendingDiff}
              diffDrawerOpen={diffDrawerOpen}
              onOpenDiffDrawer={() => setDiffDrawerOpen(true)}
              onCloseDiffDrawer={() => setDiffDrawerOpen(false)}
              onApproveDiff={handleApproveDiff}
              onRejectDiff={handleRejectDiff}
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

      <ProjectSetupModal
        open={projectModal.open}
        onOpenChange={(open) => setProjectModal((prev) => ({ ...prev, open }))}
        connected={authStatus.connected}
        editingWorkspace={projectModal.editing}
        onCreateProject={handleCreateWorkspace}
        onUpdateProject={handleUpdateWorkspace}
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
