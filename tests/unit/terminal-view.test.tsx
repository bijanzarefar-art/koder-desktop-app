// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const xterm = vi.hoisted(() => ({ instances: [] as Array<{ cols: number; rows: number; written: string[]; pasted: string[]; type: (d: string) => void; disposed: boolean }> }));
vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    cols = 90;
    rows = 28;
    options: Record<string, unknown> = {};
    written: string[] = [];
    disposed = false;
    private dataCb: (d: string) => void = () => {};
    constructor() {
      xterm.instances.push(this as never);
    }
    loadAddon() {}
    open() {}
    focus() {}
    pasted: string[] = [];
    paste(d: string) {
      this.pasted.push(d);
    }
    write(d: string) {
      this.written.push(d);
    }
    onData(cb: (d: string) => void) {
      this.dataCb = cb;
      return { dispose() {} };
    }
    onResize() {
      return { dispose() {} };
    }
    type(d: string) {
      this.dataCb(d);
    }
    dispose() {
      this.disposed = true;
    }
  },
}));
vi.mock('@xterm/addon-fit', () => ({ FitAddon: class { fit() {} } }));
vi.mock('@xterm/xterm/css/xterm.css', () => ({}));

import { ApiProvider } from '../../src/renderer/src/api/ApiContext';
import { TerminalView } from '../../src/renderer/src/features/terminal/TerminalView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import { ThemeProvider } from '../../src/renderer/src/theme/ThemeContext';
import type { KoderDesktopApi } from '../../src/shared/ipc';

class RO {
  observe() {}
  disconnect() {}
}
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = RO;

afterEach(() => {
  cleanup();
  xterm.instances.length = 0;
});

function fakeApi() {
  let onData: (p: { id: string; data: string }) => void = () => {};
  let onExit: (p: { id: string; code: number | null }) => void = () => {};
  const terminal = {
    open: vi.fn(async () => ({ id: 't1', cwd: '/work/my project' })),
    write: vi.fn(async () => undefined),
    resize: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  };
  const api = {
    terminal,
    events: {
      onTerminalData: (l: typeof onData) => ((onData = l), () => undefined),
      onTerminalExit: (l: typeof onExit) => ((onExit = l), () => undefined),
    },
  } as unknown as KoderDesktopApi;
  return { api, terminal, emit: (data: string) => onData({ id: 't1', data }), exit: (code: number) => onExit({ id: 't1', code }) };
}

const view = (api: KoderDesktopApi, visible = true, inject: { seq: number; text: string } | null = null) => (
  <ApiProvider api={api}>
    <ThemeProvider>
      <I18nProvider initialLocale="en">
        <TerminalView workspaceId="w1" visible={visible} inject={inject} />
      </I18nProvider>
    </ThemeProvider>
  </ApiProvider>
);
const mount = (api: KoderDesktopApi, visible = true, inject: { seq: number; text: string } | null = null) => render(view(api, visible, inject));

describe('TerminalView', () => {
  it("opens koder for the project, shows its output, and sends what is typed (a slash command) to it", async () => {
    const f = fakeApi();
    mount(f.api);
    await waitFor(() => expect(f.terminal.open).toHaveBeenCalledWith({ workspaceId: 'w1', cols: 90, rows: 28 }));
    expect(screen.getByTestId('terminal-host').getAttribute('dir')).toBe('ltr');
    await act(async () => {});
    expect(screen.getByTestId('terminal-cwd').textContent).toBe('/work/my project'); // the folder koder works in
    expect(screen.getByTestId('terminal-cwd').getAttribute('dir')).toBe('ltr');
    act(() => f.emit('koder ❯ '));
    expect(xterm.instances[0].written).toEqual(['koder ❯ ']);
    act(() => xterm.instances[0].type('/model\r'));
    expect(f.terminal.write).toHaveBeenCalledWith({ id: 't1', data: '/model\r' });
  });

  it('says when the session ended and starts a fresh one on request; leaving closes it', async () => {
    const f = fakeApi();
    const { unmount } = mount(f.api);
    await waitFor(() => expect(f.terminal.open).toHaveBeenCalledTimes(1));
    await act(async () => {});
    act(() => f.exit(0));
    expect(screen.getByTestId('terminal-ended')).toBeTruthy();
    fireEvent.click(screen.getByTestId('terminal-restart-btn'));
    await waitFor(() => expect(f.terminal.open).toHaveBeenCalledTimes(2));
    expect(xterm.instances[0].disposed).toBe(true);
    unmount();
    await waitFor(() => expect(f.terminal.close).toHaveBeenCalledWith('t1'));
  });

  it('shows the reason when koder cannot start', async () => {
    const f = fakeApi();
    f.terminal.open.mockRejectedValueOnce(new Error('Project folder not found'));
    mount(f.api);
    await waitFor(() => expect(screen.getByTestId('terminal-ended').textContent).toContain('Project folder not found'));
  });

  it('puts sent text at the prompt once the session runs, without pressing Enter, and strips control characters', async () => {
    const f = fakeApi();
    const { rerender } = mount(f.api, true, { seq: 1, text: 'npm test\u001b[2J\r\n' }); // sent before the session is up
    expect(xterm.instances[0].pasted).toEqual([]);
    await waitFor(() => expect(xterm.instances[0].pasted).toEqual(['npm test[2J'])); // the escape character is gone, no trailing newline
    expect(f.terminal.write).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.stringContaining('\r') }));
    rerender(view(f.api, true, { seq: 2, text: 'npm test' })); // the same text can be sent again
    expect(xterm.instances[0].pasted).toEqual(['npm test[2J', 'npm test']);
    rerender(view(f.api, true, { seq: 2, text: 'npm test' })); // the same send is not repeated by a re-render
    expect(xterm.instances[0].pasted).toHaveLength(2);
    rerender(view(f.api, true, { seq: 3, text: '\u0007\u001b' })); // nothing left after cleaning: nothing sent
    expect(xterm.instances[0].pasted).toHaveLength(2);
  });
});
