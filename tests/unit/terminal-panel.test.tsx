// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/renderer/src/features/terminal/TerminalView', () => ({
  TerminalView: ({ projectId, visible, inject }: { projectId: string | null; visible: boolean; inject?: { seq: number; text: string } | null }) => (
    <div data-testid="fake-terminal" data-ws={projectId ?? ''} data-visible={String(visible)} data-inject={inject ? `${inject.seq}:${inject.text}` : ''} />
  ),
}));
vi.mock('../../src/renderer/src/features/chat/ChatView', () => ({
  ChatView: ({ onSendToTerminal }: { onSendToTerminal?: (t: string) => void }) => (
    <button data-testid="fake-chat" onClick={() => onSendToTerminal?.('npm test')} />
  ),
}));
vi.mock('../../src/renderer/src/features/code/DiffApprovalDrawer', () => ({ DiffApprovalDrawer: () => null }));

import { CodeView } from '../../src/renderer/src/features/code/CodeView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';

afterEach(cleanup);

// jsdom has no PointerEvent; a mouse event carries the same coordinates.
if (!('PointerEvent' in window)) {
  (window as unknown as { PointerEvent: unknown }).PointerEvent = class extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: MouseEventInit & { pointerId?: number } = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  };
}

const view = (project: { id: string } | null, session: { projectId: string | null } | null = null) => (
  <I18nProvider initialLocale="en">
    <CodeView
      {...({
        activeProject: project,
        activeSession: session,
        liveState: { streaming: false, liveText: '', liveTools: [] },
        pendingDiff: null,
        diffDrawerOpen: false,
        onOpenDiffDrawer: () => {},
        onCloseDiffDrawer: () => {},
        onApproveDiff: () => {},
        onRejectDiff: () => {},
      } as unknown as Parameters<typeof CodeView>[0])}
    />
  </I18nProvider>
);

describe('terminal side panel in Code mode', () => {
  it('opens beside the chat, keeps running when closed, and ends when the project changes', () => {
    const { rerender } = render(view({ id: 'a' }));
    expect(screen.queryByTestId('terminal-panel')).toBeNull();
    fireEvent.click(screen.getByTestId('terminal-toggle-btn'));
    expect(screen.getByTestId('terminal-panel')).toBeTruthy();
    expect(screen.getByTestId('fake-chat')).toBeTruthy();
    expect(screen.getByTestId('fake-terminal').dataset).toMatchObject({ ws: 'a', visible: 'true' });
    fireEvent.click(screen.getByTestId('terminal-toggle-btn'));
    expect(screen.getByTestId('fake-terminal').dataset.visible).toBe('false'); // still mounted: the session lives on
    rerender(view({ id: 'b' }));
    expect(screen.queryByTestId('fake-terminal')).toBeNull(); // the project changed while closed: that session ended
    fireEvent.click(screen.getByTestId('terminal-toggle-btn'));
    expect(screen.getByTestId('fake-terminal').dataset.ws).toBe('b');
  });

  it('is resized by dragging its start edge, and double-click restores the default', () => {
    render(view({ id: 'a' }));
    fireEvent.click(screen.getByTestId('terminal-toggle-btn'));
    const panel = screen.getByTestId('terminal-panel');
    const handle = screen.getByTestId('terminal-resize-handle');
    handle.setPointerCapture = () => {};
    const start = parseInt(panel.style.width, 10);
    fireEvent.pointerDown(handle, { clientX: 900, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 800, pointerId: 1 });
    expect(parseInt(panel.style.width, 10)).toBe(Math.min(start + 100, 900));
    fireEvent.pointerUp(handle, { pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 100, pointerId: 1 }); // after release nothing moves
    expect(parseInt(panel.style.width, 10)).toBe(Math.min(start + 100, 900));
    fireEvent.doubleClick(handle);
    expect(parseInt(panel.style.width, 10)).toBe(460);
  });

  it('opens in the folder the open conversation works in, even when another project is selected', () => {
    const { rerender } = render(view({ id: 'selected' }, { projectId: 'other' }));
    fireEvent.click(screen.getByTestId('terminal-toggle-btn'));
    expect(screen.getByTestId('fake-terminal').dataset.ws).toBe('other');
    rerender(view({ id: 'selected' }, { projectId: 'third' })); // open another conversation: the terminal follows
    expect(screen.getByTestId('fake-terminal').dataset.ws).toBe('third');
  });

  it('uses the chat folder (no project) for a conversation without one', () => {
    render(view({ id: 'selected' }, { projectId: null }));
    fireEvent.click(screen.getByTestId('terminal-toggle-btn'));
    expect(screen.getByTestId('fake-terminal').dataset.ws).toBe('');
  });

  it('opens the terminal and hands it the text when a code block is sent, again on a second send, never before', () => {
    render(view({ id: 'a' }, { projectId: 'a' }));
    expect(screen.queryByTestId('terminal-panel')).toBeNull();
    fireEvent.click(screen.getByTestId('fake-chat')); // "Send to terminal" from the chat
    expect(screen.getByTestId('terminal-panel')).toBeTruthy();
    expect(screen.getByTestId('fake-terminal').dataset).toMatchObject({ visible: 'true', inject: '1:npm test' });
    fireEvent.click(screen.getByTestId('fake-chat'));
    expect(screen.getByTestId('fake-terminal').dataset.inject).toBe('2:npm test');
  });

  it('has icon-only toggles for the terminal and the files, and the file panel opens next to the terminal', () => {
    render(view({ id: 'a' }, { projectId: 'a' }));
    expect(screen.getByTestId('terminal-toggle-btn').textContent).toBe('');
    expect(screen.getByTestId('terminal-toggle-btn').getAttribute('aria-label')).toBe('Terminal');
    expect(screen.getByTestId('explorer-toggle-btn').textContent).toBe('');
    expect(screen.getByTestId('explorer-toggle-btn').getAttribute('aria-label')).toBe('Files');
    expect(screen.queryByTestId('explorer-panel')).toBeNull();
    fireEvent.click(screen.getByTestId('explorer-toggle-btn'));
    fireEvent.click(screen.getByTestId('terminal-toggle-btn'));
    expect(screen.getByTestId('explorer-panel')).toBeTruthy();
    expect(screen.getByTestId('terminal-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('explorer-toggle-btn'));
    expect(screen.queryByTestId('explorer-panel')).toBeNull();
    expect(screen.getByTestId('terminal-panel')).toBeTruthy(); // the terminal is not affected
  });
});
