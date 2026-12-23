import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppModule,
  MessageRecord,
  PendingDiffBundle,
  RendererStreamPacket,
  SessionRecord,
  ProjectRecord,
} from '@shared/types';
import { useApi } from '../api/ApiContext';
import { applyStreamEvent, EMPTY_LIVE, type LiveStreamState } from '../features/chat/live-stream';
import { pickActiveSession, sessionsForPage } from '../lib/session-selection';

export interface UseSessionsOptions {
  activeModule: AppModule;
  activeProject: ProjectRecord | null;
  selectProject: (id: string) => void;
  assistantDefault: boolean;
  /** A session was opened from outside the page (a notification): leave Settings if it was open. */
  onOpenSession: () => void;
}

/** The conversations: the list and search, the open one, its messages, live stream and pending diff. */
export function useSessions(opts: UseSessionsOptions) {
  const api = useApi();
  const { activeModule, activeProject, selectProject, assistantDefault } = opts;
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messagesBySession, setMessagesBySession] = useState<Record<string, MessageRecord[]>>({});
  const [liveBySession, setLiveBySession] = useState<Record<string, LiveStreamState>>({});
  const [diffError, setDiffError] = useState<string | null>(null);
  const [pendingDiffBySession, setPendingDiffBySession] = useState<Record<string, PendingDiffBundle>>({});
  const [diffDrawerOpen, setDiffDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // The stream listener lives for the whole session of the window, so it reads the latest values through refs.
  const queryRef = useRef(searchQuery);
  queryRef.current = searchQuery;
  const onOpenRef = useRef(opts.onOpenSession);
  onOpenRef.current = opts.onOpenSession;

  const pageMode = activeModule === 'code' ? 'code' : 'chat';
  const filteredSessions = useMemo(
    () => sessionsForPage(sessions, pageMode, activeProject),
    [sessions, pageMode, activeProject],
  );
  const activeSession = useMemo(
    () => pickActiveSession(filteredSessions, activeSessionId),
    [filteredSessions, activeSessionId],
  );

  const refreshSessions = useCallback(
    async (query = '') => {
      if (!api) return;
      setSessions(query.trim() ? await api.sessions.search(query) : await api.sessions.list(null));
    },
    [api],
  );

  const refreshMessages = useCallback(
    async (sessionId: string) => {
      if (!api) return;
      const msgs = await api.sessions.getMessages(sessionId);
      setMessagesBySession((prev) => ({ ...prev, [sessionId]: msgs }));
      const diff = await api.sessions.getPendingDiff(sessionId);
      if (diff) setPendingDiffBySession((prev) => ({ ...prev, [sessionId]: diff }));
    },
    [api],
  );

  useEffect(() => {
    if (!api) return;
    void refreshSessions('');
    const unsubStream = api.events.onStream((packet: RendererStreamPacket) => {
      setLiveBySession((prev) => applyStreamEvent(prev, packet));
      if (packet.event.type === 'result') {
        void refreshMessages(packet.sessionId);
        void refreshSessions(queryRef.current);
      }
    });
    const unsubDiff = api.events.onDiffReady((bundle) => {
      setPendingDiffBySession((prev) => ({ ...prev, [bundle.sessionId]: bundle }));
      setDiffError(null);
      setDiffDrawerOpen(true);
    });
    const unsubOpen = api.events.onOpenSession((id) => {
      onOpenRef.current();
      setActiveSessionId(id);
    });
    return () => {
      unsubStream();
      unsubDiff();
      unsubOpen();
    };
  }, [api, refreshSessions, refreshMessages]);

  useEffect(() => {
    if (activeSession?.id) void refreshMessages(activeSession.id);
  }, [activeSession?.id, refreshMessages]);

  const search = (q: string) => {
    setSearchQuery(q);
    void refreshSessions(q);
  };

  const createSession = async (assistantMode: boolean, projectId?: string) => {
    if (!api) return;
    if (projectId) selectProject(projectId);
    const created = await api.sessions.create({
      projectId: projectId ?? activeProject?.id ?? null,
      mode: pageMode,
      title: `${pageMode === 'code' ? 'Code' : 'Chat'} · ${new Date().toLocaleTimeString()}`,
      assistantMode,
    });
    setSessions((prev) => [created, ...prev]);
    setActiveSessionId(created.id);
  };

  const renameSession = async (id: string, title: string) => {
    if (!api) return;
    const updated = await api.sessions.rename({ id, title });
    setSessions((prev) => prev.map((x) => (x.id === id ? { ...x, title: updated.title } : x)));
  };

  const deleteSession = async (id: string) => {
    if (!api) return;
    await api.sessions.delete(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) setActiveSessionId(null);
  };

  const sendMessage = async (text: string, attachments?: string[]) => {
    if (!api) return;
    let target = activeSession;
    if (!target) {
      target = await api.sessions.create({
        projectId: activeProject?.id ?? null,
        mode: pageMode,
        title: text.slice(0, 48),
        assistantMode: assistantDefault,
      });
      const created = target;
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
    }
    const id = target.id;
    setLiveBySession((prev) => ({ ...prev, [id]: { streaming: true, liveText: '', liveTools: [] } }));
    await api.sessions.sendMessage({ sessionId: id, text, attachments });
    await refreshMessages(id);
  };

  const cancelTurn = async () => {
    if (!activeSession || !api) return;
    await api.sessions.cancelTurn(activeSession.id);
  };

  const resumeSession = async (id: string) => {
    if (!api) return;
    const updated = await api.sessions.resume(id);
    setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const settleDiff = async (sessionId: string, decide: 'approveDiff' | 'rejectDiff') => {
    if (!api) return;
    setDiffError(null);
    try {
      await api.sessions[decide](sessionId);
    } catch (e) {
      setDiffError(e instanceof Error ? e.message : 'Failed');
      return;
    }
    setPendingDiffBySession((prev) => {
      const copy = { ...prev };
      delete copy[sessionId];
      return copy;
    });
    setDiffDrawerOpen(false);
  };

  return {
    sessions,
    filteredSessions,
    activeSession,
    setActiveSessionId,
    searchQuery,
    search,
    createSession,
    renameSession,
    deleteSession,
    sendMessage,
    cancelTurn,
    resumeSession,
    approveDiff: (id: string) => settleDiff(id, 'approveDiff'),
    rejectDiff: (id: string) => settleDiff(id, 'rejectDiff'),
    diffDrawerOpen,
    setDiffDrawerOpen,
    diffError,
    activeMessages: activeSession ? (messagesBySession[activeSession.id] ?? []) : [],
    activeLive: activeSession ? (liveBySession[activeSession.id] ?? EMPTY_LIVE) : EMPTY_LIVE,
    activePendingDiff: activeSession ? (pendingDiffBySession[activeSession.id] ?? null) : null,
    messagesBySession,
  };
}
