import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { useI18n } from '@renderer/i18n/I18nContext';
import { useTheme } from '@renderer/theme/ThemeContext';
import { Button } from '@renderer/components/ui/button';
import { useApi } from '../../api/ApiContext';
import { sanitizeForTerminal } from '../../lib/terminal-input';

const LIGHT = { background: '#ffffff', foreground: '#1b2a22', cursor: '#15803d', selectionBackground: '#bbf7d0' };
const DARK = { background: '#0c1411', foreground: '#dbe7df', cursor: '#4ade80', selectionBackground: '#14532d' };

/**
 * koder's own interactive session for the project, drawn by xterm.js: this is where `/model`, `/status`,
 * `/theme`, `/permissions` and every other slash command work, because koder runs as it does in a terminal.
 * The chat next to it keeps its structured view; this one is the real thing.
 */
export function TerminalView({ workspaceId, visible, inject = null }: { workspaceId: string | null; visible: boolean; inject?: { seq: number; text: string } | null }) {
  const api = useApi();
  const { t } = useI18n();
  const { theme } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<Terminal | null>(null);
  const fit = useRef<FitAddon | null>(null);
  const idRef = useRef<string | null>(null);
  const [run, setRun] = useState(0);
  const [exited, setExited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cwd, setCwd] = useState<string | null>(null);
  // Text sent from a chat message: pasted at the prompt once the session is running, never followed by Enter.
  const pending = useRef<string[]>([]);
  const flush = useCallback(() => {
    const x = term.current;
    if (!x || !idRef.current) return;
    for (const text of pending.current.splice(0)) x.paste(text);
    x.focus();
  }, []);

  const refit = useCallback(() => {
    const el = host.current;
    if (!el || el.clientWidth === 0 || el.clientHeight === 0) return;
    try {
      fit.current?.fit();
    } catch {
      // not measurable yet
    }
  }, []);

  useEffect(() => {
    if (!api || !host.current) return;
    setExited(false);
    setError(null);
    const xterm = new Terminal({
      cursorBlink: true,
      convertEol: false,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: 13,
      scrollback: 5000,
      theme: document.documentElement.classList.contains('dark') ? DARK : LIGHT,
    });
    const fitAddon = new FitAddon();
    xterm.loadAddon(fitAddon);
    xterm.open(host.current);
    term.current = xterm;
    fit.current = fitAddon;
    refit();

    let alive = true;
    let id: string | null = null;
    const offData = api.events.onTerminalData((p) => {
      if (p.id === id) xterm.write(p.data);
    });
    const offExit = api.events.onTerminalExit((p) => {
      if (p.id === id) setExited(true);
    });
    const sub = xterm.onData((data) => {
      if (id) void api.terminal.write({ id, data }).catch(() => undefined);
    });
    const subSize = xterm.onResize(({ cols, rows }) => {
      if (id) void api.terminal.resize({ id, cols, rows }).catch(() => undefined);
    });

    void api.terminal
      .open({ workspaceId, cols: xterm.cols, rows: xterm.rows })
      .then((r) => {
        if (!alive) {
          void api.terminal.close(r.id);
          return;
        }
        id = r.id;
        setCwd(r.cwd);
        idRef.current = r.id;
        flush();
        void api.terminal.resize({ id, cols: xterm.cols, rows: xterm.rows }).catch(() => undefined);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));

    const observer = new ResizeObserver(() => refit());
    observer.observe(host.current);

    return () => {
      alive = false;
      observer.disconnect();
      offData();
      offExit();
      sub.dispose();
      subSize.dispose();
      if (id) void api.terminal.close(id).catch(() => undefined);
      idRef.current = null;
      xterm.dispose();
      term.current = null;
      fit.current = null;
    };
  }, [api, workspaceId, run, refit, flush]);

  const lastSeq = useRef(0);
  useEffect(() => {
    if (!inject || inject.seq === lastSeq.current) return;
    lastSeq.current = inject.seq;
    const clean = sanitizeForTerminal(inject.text);
    if (clean) pending.current.push(clean);
    flush();
  }, [inject, flush]);

  useEffect(() => {
    if (term.current) term.current.options.theme = theme === 'dark' ? DARK : LIGHT;
  }, [theme]);

  useEffect(() => {
    if (visible) {
      refit();
      term.current?.focus();
    }
  }, [visible, refit]);

  return (
    <div className={visible ? 'relative flex min-h-0 flex-1 flex-col' : 'hidden'} data-testid="terminal-view">
      {cwd && (
        <div
          dir="ltr"
          title={cwd}
          data-testid="terminal-cwd"
          className="truncate border-b border-border bg-muted/40 px-3 py-1 text-start font-mono text-[11px] text-muted-foreground"
          style={{ unicodeBidi: 'isolate' }}
        >
          {cwd}
        </div>
      )}
      <div
        ref={host}
        dir="ltr"
        data-testid="terminal-host"
        className="min-h-0 flex-1 overflow-hidden bg-card p-2"
        style={{ unicodeBidi: 'isolate' }}
      />
      {(exited || error) && (
        <div
          className="flex items-center justify-between gap-3 border-t border-border bg-muted/50 px-4 py-2 text-xs text-muted-foreground"
          data-testid="terminal-ended"
        >
          <span dir="auto">{error ?? t.code.terminalEnded}</span>
          <Button type="button" size="sm" variant="outline" data-testid="terminal-restart-btn" onClick={() => setRun((n) => n + 1)}>
            <RotateCw className="h-3.5 w-3.5" />
            <span>{t.code.terminalRestart}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
