// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/renderer/src/App';
import { ApiProvider } from '../../src/renderer/src/api/ApiContext';

beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function fakeApi(locale: 'en' | 'fa' = 'en') {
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
    app: { getSettings: vi.fn(async () => ({ locale, theme: 'light' })) },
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

async function setup(locale: 'en' | 'fa' = 'en') {
  const api = fakeApi(locale);
  render(
    <ApiProvider api={api as never}>
      <App initialLocale={locale} />
    </ApiProvider>,
  );
  await waitFor(() => expect(api.workspaces.list).toHaveBeenCalled());
  return api;
}

const sidebar = () => screen.getByTestId('app-sidebar');

describe('Figma-style sidebar', () => {
  it('shows MAIN and SETTINGS sections and a collapsible conversation sub-list', async () => {
    await setup();
    const bar = sidebar();
    expect(bar.getAttribute('data-collapsed')).toBe('false');
    expect(within(bar).getByTestId('sidebar-section-main')).toBeInTheDocument();
    expect(within(bar).getByText('Main')).toBeInTheDocument();
    expect(within(bar).getByTestId('sidebar-menu-btn')).toBeInTheDocument();
    expect(within(bar).getByTestId('sidebar-section-settings')).toBeInTheDocument();
    expect(within(bar).getByText('Main').closest('[data-testid="sidebar-section-settings"]')).toBeNull();

    // The conversation list sits under its own chevron; folding it hides the list.
    const toggle = within(bar).getByTestId('sidebar-workspace-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(within(bar).getByTestId('session-list')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(within(bar).queryByTestId('session-list')).toBeNull();
    fireEvent.click(toggle);
    expect(within(bar).getByTestId('session-list')).toBeInTheDocument();
  });

  it('folds into an icon rail with tooltips, keeps navigation, and opens the list as a floating panel', async () => {
    await setup();
    const bar = sidebar();
    const collapse = within(bar).getByTestId('sidebar-collapse-btn');
    expect(collapse.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(collapse);
    expect(bar.getAttribute('data-collapsed')).toBe('true');
    expect(collapse.getAttribute('aria-expanded')).toBe('false');

    // Icon rail: the test ids stay, labels become tooltips.
    expect(within(bar).getByTestId('new-session-btn')).toBeInTheDocument();
    expect(within(bar).getByTestId('nav-flows')).toBeInTheDocument();
    expect(within(bar).getByTestId('nav-schedules')).toBeInTheDocument();
    expect(within(bar).getByText('Schedules')).toBeInTheDocument();
    expect(within(bar).queryByTestId('session-list')).toBeNull();

    // The conversation list floats beside the rail and closes on an outside click.
    const workspaceBtn = within(bar).getByTestId('sidebar-workspace-btn');
    const workspaceTip = () => workspaceBtn.closest('span')?.querySelector('[role="tooltip"]');
    expect(workspaceTip()).not.toBeNull();
    fireEvent.click(workspaceBtn);
    const flyout = within(bar).getByTestId('sidebar-workspace-flyout');
    // The hover tip steps aside so it does not cover the open panel.
    expect(workspaceTip()).toBeNull();
    expect(within(flyout).getByTestId('session-list')).toBeInTheDocument();
    expect(within(flyout).getByText('chat one')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(within(bar).queryByTestId('sidebar-workspace-flyout')).toBeNull();

    // Clicking a navigation item still moves the page while folded.
    fireEvent.click(within(bar).getByTestId('nav-flows'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Flows & Inbox');

    fireEvent.click(collapse);
    expect(bar.getAttribute('data-collapsed')).toBe('false');
    expect(window.localStorage.getItem('koder.sidebarCollapsed')).toBe('0');
  });

  it('the brand menu folds the sidebar and opens Settings', async () => {
    await setup();
    const bar = sidebar();
    fireEvent.click(within(bar).getByTestId('sidebar-menu-btn'));
    expect(within(bar).getByTestId('sidebar-menu')).toBeInTheDocument();
    fireEvent.click(within(bar).getByTestId('sidebar-menu-collapse'));
    expect(bar.getAttribute('data-collapsed')).toBe('true');
    expect(within(bar).queryByTestId('sidebar-menu')).toBeNull();

    // Open it again and use the menu's Settings entry.
    fireEvent.click(within(bar).getByTestId('sidebar-collapse-btn'));
    fireEvent.click(within(bar).getByTestId('sidebar-menu-btn'));
    fireEvent.click(within(bar).getByTestId('sidebar-menu-settings'));
    expect(screen.getByTestId('settings-view')).toBeInTheDocument();
  });

  it('starts folded when the choice was saved before, and shows the mode-specific list in the flyout', async () => {
    window.localStorage.setItem('koder.sidebarCollapsed', '1');
    await setup();
    const bar = sidebar();
    expect(bar.getAttribute('data-collapsed')).toBe('true');
    expect(within(bar).queryByTestId('session-list')).toBeNull();
    fireEvent.click(within(bar).getByTestId('sidebar-workspace-btn'));
    expect(within(within(bar).getByTestId('sidebar-workspace-flyout')).getByText('chat one')).toBeInTheDocument();
  });

  it('speaks Persian when the app is in Persian', async () => {
    await setup('fa');
    const bar = sidebar();
    expect(within(bar).getByText('اصلی')).toBeInTheDocument();
    expect(within(bar).getByTestId('sidebar-collapse-btn').getAttribute('aria-label')).toBe('جمع کردن سایدبار');
    fireEvent.click(within(bar).getByTestId('sidebar-collapse-btn'));
    expect(within(bar).getByTestId('sidebar-collapse-btn').getAttribute('aria-label')).toBe('باز کردن سایدبار');
    expect(within(bar).getByText('زمان‌بندی‌ها')).toBeInTheDocument();
  });
});
