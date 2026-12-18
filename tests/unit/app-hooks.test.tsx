// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '../../src/renderer/src/api/ApiContext';
import { useSessions } from '../../src/renderer/src/hooks/useSessions';
import { useWorkspaces } from '../../src/renderer/src/hooks/useWorkspaces';
import type { KoderDesktopApi } from '../../src/shared/ipc';

afterEach(cleanup);

const ws = (id: string, extra = {}) => ({ id, name: id, localPath: `/p/${id}`, ...extra });
const session = (id: string, workspaceId: string | null, mode = 'chat') => ({ id, workspaceId, mode, title: id });

function fakeApi(over: Record<string, unknown> = {}) {
  const handlers: Record<string, (x: never) => void> = {};
  const on = (name: string) => (cb: (x: never) => void) => {
    handlers[name] = cb;
    return () => delete handlers[name];
  };
  const api = {
    workspaces: {
      list: vi.fn(async () => [ws('a'), ws('b')]),
      create: vi.fn(async (i: { name: string }) => ws(i.name)),
      update: vi.fn(async (p: { id: string; name?: string }) => ws(p.id, { name: p.name })),
      delete: vi.fn(async () => undefined),
      pickFolder: vi.fn(async () => '/Users/me/my project'),
    },
    sessions: {
      list: vi.fn(async () => [session('s1', 'a'), session('s2', 'b')]),
      search: vi.fn(async () => [session('s2', 'b')]),
      create: vi.fn(async (i: { workspaceId: string | null; mode: string; title: string }) => session('new', i.workspaceId, i.mode)),
      getMessages: vi.fn(async () => []),
      getPendingDiff: vi.fn(async () => null),
      sendMessage: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
      rename: vi.fn(async (i: { title: string }) => ({ title: i.title })),
      approveDiff: vi.fn(async () => undefined),
      rejectDiff: vi.fn(async () => undefined),
    },
    events: { onStream: on('stream'), onDiffReady: on('diff'), onOpenSession: on('open') },
    ...over,
  };
  return { api: api as unknown as KoderDesktopApi, raw: api, handlers };
}
const wrap = (api: KoderDesktopApi) => ({ children }: { children: ReactNode }) => <ApiProvider api={api}>{children}</ApiProvider>;

describe('useWorkspaces', () => {
  it('loads the projects, picks the first, and adds, renames and removes them', async () => {
    const { api, raw } = fakeApi();
    const { result } = renderHook(() => useWorkspaces(), { wrapper: wrap(api) });
    await waitFor(() => expect(result.current.activeWorkspace?.id).toBe('a'));
    await act(() => result.current.openFolder());
    expect(raw.workspaces.create).toHaveBeenCalledWith({ name: 'my project', localPath: '/Users/me/my project' });
    expect(result.current.activeWorkspace?.id).toBe('my project');
    await act(() => result.current.updateWorkspace({ id: 'a', name: 'Alpha' }));
    expect(result.current.workspaces.find((w) => w.id === 'a')?.name).toBe('Alpha');
    await act(() => result.current.deleteWorkspace('my project'));
    expect(result.current.workspaces.map((w) => w.id)).toEqual(['a', 'b']);
    expect(result.current.activeWorkspace?.id).toBe('a'); // falls back to the first
  });
});

describe('useSessions', () => {
  const opts = (over = {}) => ({
    activeModule: 'chat' as const,
    activeWorkspace: null,
    selectWorkspace: vi.fn(),
    assistantDefault: false,
    onOpenSession: vi.fn(),
    ...over,
  });

  it('lists the conversations, creates one in the page mode, and sends into it', async () => {
    const { api, raw } = fakeApi();
    const { result } = renderHook(() => useSessions(opts({ activeModule: 'code', activeWorkspace: ws('a') })), { wrapper: wrap(api) });
    await waitFor(() => expect(result.current.sessions).toHaveLength(2));
    await act(() => result.current.sendMessage('hello there'));
    expect(raw.sessions.create).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: 'a', mode: 'code', title: 'hello there' }));
    expect(raw.sessions.sendMessage).toHaveBeenCalledWith({ sessionId: 'new', text: 'hello there', attachments: undefined });
    expect(result.current.activeSession?.id).toBe('new');
  });

  it('searches, renames and deletes', async () => {
    const { api, raw } = fakeApi();
    const { result } = renderHook(() => useSessions(opts()), { wrapper: wrap(api) });
    await waitFor(() => expect(result.current.sessions).toHaveLength(2));
    await act(async () => result.current.search('two'));
    expect(raw.sessions.search).toHaveBeenCalledWith('two');
    await waitFor(() => expect(result.current.sessions.map((s) => s.id)).toEqual(['s2']));
    await act(() => result.current.renameSession('s2', 'Renamed'));
    expect(result.current.sessions[0]?.title).toBe('Renamed');
    await act(() => result.current.deleteSession('s2'));
    expect(result.current.sessions).toEqual([]);
  });

  it('shows a diff when one is ready and settles it on approve', async () => {
    const { api, raw, handlers } = fakeApi();
    const { result } = renderHook(() => useSessions(opts()), { wrapper: wrap(api) });
    await waitFor(() => expect(result.current.sessions).toHaveLength(2));
    act(() => result.current.setActiveSessionId('s1'));
    act(() => handlers.diff!({ sessionId: 's1', files: [] } as never));
    expect(result.current.diffDrawerOpen).toBe(true);
    expect(result.current.activePendingDiff?.sessionId).toBe('s1');
    await act(() => result.current.approveDiff('s1'));
    expect(raw.sessions.approveDiff).toHaveBeenCalledWith('s1');
    expect(result.current.activePendingDiff).toBeNull();
    expect(result.current.diffDrawerOpen).toBe(false);
  });

  it('opens a session asked for from outside, and reloads with the current search when a turn ends', async () => {
    const { api, raw, handlers } = fakeApi();
    const o = opts();
    const { result } = renderHook(() => useSessions(o), { wrapper: wrap(api) });
    await waitFor(() => expect(result.current.sessions).toHaveLength(2));
    act(() => handlers.open!('s2' as never));
    expect(o.onOpenSession).toHaveBeenCalled();
    expect(result.current.activeSession?.id).toBe('s2');
    await act(async () => result.current.search('two'));
    raw.sessions.search.mockClear();
    await act(async () => handlers.stream!({ sessionId: 's2', event: { type: 'result' } } as never));
    expect(raw.sessions.search).toHaveBeenCalledWith('two'); // not the empty query it had at mount
  });
});
