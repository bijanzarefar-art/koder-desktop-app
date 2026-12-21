// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/renderer/src/App';
import { ApiProvider } from '../../src/renderer/src/api/ApiContext';

afterEach(cleanup);

function fakeApi() {
  const ok = async () => undefined;
  const unsub = () => () => undefined;
  const ws = {
    id: 'w1',
    name: 'BareshDesign',
    localPath: '/tmp/baresh',
    cloudWorkspace: null,
    defaultMode: 'local',
    permissionPolicy: 'ask',
    resourcePreset: 'balanced',
    localOnly: false,
  };
  const chat = { id: 'c1', workspaceId: 'w1', mode: 'chat', title: 'chat one', koderContextId: null, crashed: false };
  const code = { id: 'k1', workspaceId: 'w1', mode: 'code', title: 'code one', koderContextId: null, crashed: false };
  return {
    app: { getSettings: vi.fn(async () => ({ locale: 'en', theme: 'light' })) },
    workspaces: { list: vi.fn(async () => [ws]), create: vi.fn(async () => ws), update: vi.fn(async () => ws), delete: vi.fn(ok) },
    sessions: {
      list: vi.fn(async () => [chat, code]),
      search: vi.fn(async () => [chat, code]),
      getMessages: vi.fn(async () => []),
      getPendingDiff: vi.fn(async () => null),
      create: vi.fn(async () => code),
      sendMessage: vi.fn(ok),
    },
    auth: { getStatus: vi.fn(async () => ({ connected: false, serverUrl: 'https://api.foldrun.io' })) },
    status: { get: vi.fn(async () => null), setBudget: vi.fn(ok) },
    skills: { list: vi.fn(async () => []) },
    events: { onStatus: unsub, onOpenSession: unsub, onStream: unsub, onDiffReady: unsub, onAuthRequired: unsub, onScheduleUpdated: unsub, onTerminalData: unsub, onTerminalExit: unsub, onUpdaterStatus: unsub },
    schedules: { listLocal: vi.fn(async () => []), listRuns: vi.fn(async () => []), listCloud: vi.fn(async () => []) },
    flows: { listInbox: vi.fn(async () => []), list: vi.fn(async () => []), listRuns: vi.fn(async () => []) },
  };
}

function setup() {
  const api = fakeApi();
  render(
    <ApiProvider api={api as never}>
      <App initialLocale="en" />
    </ApiProvider>,
  );
  return api;
}

const selected = (id: string) => screen.getByTestId(id).getAttribute('aria-selected');
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

describe('Flows and Schedules keep the workspace they were opened from', () => {
  it('keeps the Code tab, its projects and New project while browsing Flows and Schedules', async () => {
    const api = setup();
    await waitFor(() => expect(api.workspaces.list).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('mode-switch-code'));
    expect(selected('mode-switch-code')).toBe('true');
    expect(screen.getByTestId('project-w1')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-flows'));
    expect(heading()).toBe('Flows & Inbox');
    // Still in Code: the tab stays lit and the sidebar stays on projects (never the chat recents).
    expect(selected('mode-switch-code')).toBe('true');
    expect(selected('mode-switch-chat')).toBe('false');
    expect(screen.getByTestId('project-w1')).toBeTruthy();
    expect(screen.getByTestId('new-project-btn')).toBeTruthy();
    expect(screen.queryByTestId('session-list')).toBeNull();

    fireEvent.click(screen.getByTestId('nav-schedules'));
    expect(heading()).toBe('Schedules');
    expect(selected('mode-switch-code')).toBe('true');
    expect(screen.getByTestId('project-w1')).toBeTruthy();
    expect(screen.queryByTestId('session-list')).toBeNull();
  });

  it('keeps the Chat tab and chat recents when Flows is opened from Chat', async () => {
    const api = setup();
    await waitFor(() => expect(api.workspaces.list).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('mode-switch-chat'));
    expect(selected('mode-switch-chat')).toBe('true');
    expect(screen.getByTestId('session-list')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-flows'));
    expect(heading()).toBe('Flows & Inbox');
    expect(selected('mode-switch-chat')).toBe('true');
    expect(selected('mode-switch-code')).toBe('false');
    expect(screen.getByTestId('session-list')).toBeTruthy();
    expect(screen.getByTestId('new-session-btn')).toBeTruthy();
    expect(screen.queryByTestId('project-w1')).toBeNull();
  });

  it('the top tabs still switch the workspace from Flows', async () => {
    const api = setup();
    await waitFor(() => expect(api.workspaces.list).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('mode-switch-code'));
    fireEvent.click(screen.getByTestId('nav-schedules'));
    expect(selected('mode-switch-code')).toBe('true');

    fireEvent.click(screen.getByTestId('mode-switch-chat'));
    expect(heading()).toBe('Chat');
    expect(selected('mode-switch-chat')).toBe('true');
    expect(screen.getByTestId('session-list')).toBeTruthy();
  });
});
