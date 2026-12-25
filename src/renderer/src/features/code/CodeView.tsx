import { useEffect, useRef, useState } from 'react';
import { FileDiff, FolderTree, SquareTerminal } from 'lucide-react';
import type { PendingDiffBundle } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { ChatView } from '../chat/ChatView';
import { explorerTarget, terminalProjectId } from '../../lib/session-selection';
import { clampPanel, PANEL_DEFAULT, widthAfterDrag } from '../../lib/panel-size';
import { readTerminalWidth, writeTerminalWidth } from '../../lib/preferences';
import { FileExplorer } from '../files/FileExplorer';
import { TerminalView } from '../terminal/TerminalView';
import { DiffApprovalDrawer } from './DiffApprovalDrawer';

type ChatViewProps = Parameters<typeof ChatView>[0];

interface CodeViewProps extends Omit<ChatViewProps, 'mode'> {
  pendingDiff: PendingDiffBundle | null;
  diffDrawerOpen: boolean;
  diffError?: string | null;
  onOpenDiffDrawer: () => void;
  onCloseDiffDrawer: () => void;
  onApproveDiff: (sessionId: string) => void;
  onRejectDiff: (sessionId: string) => void;
}

export function CodeView({
  pendingDiff,
  diffDrawerOpen,
  diffError,
  onOpenDiffDrawer,
  onCloseDiffDrawer,
  onApproveDiff,
  onRejectDiff,
  ...chatProps
}: CodeViewProps) {
  const { t, dir } = useI18n();
  const changedCount = pendingDiff?.files.length ?? 0;
  // The terminal opens in the folder the open conversation works in.
  const projectId = terminalProjectId(chatProps.activeSession, chatProps.activeProject);
  // The terminal lives in a panel at the end side. Once opened it keeps running while the panel is closed,
  // until the project changes.
  const [panelOpen, setPanelOpen] = useState(false);
  // The file explorer: a read-only look at the same folder, in a panel beside the terminal.
  const [explorerOpen, setExplorerOpen] = useState(false);
  const fileTarget = explorerTarget(chatProps.activeSession, chatProps.activeProject);
  const [opened, setOpened] = useState<{ projectId: string | null } | null>(null);
  useEffect(() => {
    if (opened && opened.projectId !== projectId) setOpened(panelOpen ? { projectId } : null);
  }, [projectId, opened, panelOpen]);
  const [panelWidth, setPanelWidth] = useState(() => clampPanel(readTerminalWidth() ?? PANEL_DEFAULT, window.innerWidth));
  const drag = useRef<{ startWidth: number; startX: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const sign = dir === 'rtl' ? -1 : 1;
  const onHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startWidth: panelWidth, startX: e.clientX };
    setDragging(true);
  };
  const onHandleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current) setPanelWidth(widthAfterDrag(drag.current.startWidth, drag.current.startX, e.clientX, sign, window.innerWidth));
  };
  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    writeTerminalWidth(panelWidth);
  };
  // Text sent from a chat message waits here until the terminal has taken it. `seq` makes the same text sendable twice.
  const [outgoing, setOutgoing] = useState<{ seq: number; text: string } | null>(null);
  const sendToTerminal = (text: string) => {
    setPanelOpen(true);
    setOpened((cur) => cur ?? { projectId });
    setOutgoing((cur) => ({ seq: (cur?.seq ?? 0) + 1, text }));
  };
  const toggleTerminal = () => {
    const next = !panelOpen;
    setPanelOpen(next);
    if (next && !opened) setOpened({ projectId });
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-border bg-muted/35 px-4 py-1.5 text-xs">
        <span className="text-muted-foreground">{t.code.headerTitle}</span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={explorerOpen ? 'secondary' : 'outline'}
            aria-pressed={explorerOpen}
            data-testid="explorer-toggle-btn"
            aria-label={t.code.explorer}
            title={t.code.explorer}
            onClick={() => setExplorerOpen((v) => !v)}
          >
            <FolderTree className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={panelOpen ? 'secondary' : 'outline'}
            aria-pressed={panelOpen}
            data-testid="terminal-toggle-btn"
            aria-label={t.code.tabTerminal}
            title={t.code.tabTerminal}
            onClick={toggleTerminal}
          >
            <SquareTerminal className="h-3.5 w-3.5" />
          </Button>
        <Button
          type="button"
          size="sm"
          variant={changedCount > 0 ? 'default' : 'outline'}
          data-testid="open-diff-drawer-btn"
          onClick={onOpenDiffDrawer}
        >
          <FileDiff className="h-3.5 w-3.5" />
          <span>{t.common.inspectDiff}</span>
          {changedCount > 0 && <Badge variant="secondary">{changedCount}</Badge>}
        </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <ChatView mode="code" {...chatProps} onSendToTerminal={sendToTerminal} />
        </div>
        {explorerOpen && (
          <aside
            data-testid="explorer-panel"
            aria-label={t.code.explorer}
            className="flex w-[280px] shrink-0 flex-col border-s border-border bg-card"
          >
            <FileExplorer target={fileTarget} />
          </aside>
        )}
        {(panelOpen || opened) && (
          <aside
            data-testid="terminal-panel"
            aria-label={t.code.tabTerminal}
            style={{ width: panelWidth }}
            className={`${panelOpen ? 'flex' : 'hidden'} relative min-w-[300px] max-w-[80%] shrink-0 flex-col border-s border-border bg-card`}
          >
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t.code.resizeTerminal}
              aria-valuenow={panelWidth}
              data-testid="terminal-resize-handle"
              tabIndex={0}
              title={t.code.resizeTerminal}
              onPointerDown={onHandleDown}
              onPointerMove={onHandleMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDoubleClick={() => {
                setPanelWidth(PANEL_DEFAULT);
                writeTerminalWidth(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Home' || e.key === 'End') {
                  e.preventDefault();
                  const next = clampPanel(e.key === 'End' ? 0 : 99999, window.innerWidth);
                  setPanelWidth(next);
                  writeTerminalWidth(next);
                }
              }}
              className={`absolute inset-y-0 -start-1 z-10 w-2 cursor-col-resize touch-none transition-colors hover:bg-primary/40 focus-visible:bg-primary/50 ${dragging ? 'bg-primary/50' : ''}`}
            />
            {dragging && <div className="fixed inset-0 z-20 cursor-col-resize" aria-hidden />}
            {opened && <TerminalView key={opened.projectId ?? 'chat-folder'} projectId={opened.projectId} visible={panelOpen} inject={outgoing} />}
          </aside>
        )}
      </div>
      <DiffApprovalDrawer
        open={diffDrawerOpen}
        diffBundle={pendingDiff}
        onClose={onCloseDiffDrawer}
        onApprove={onApproveDiff}
        onReject={onRejectDiff}
        error={diffError}
        turnRunning={chatProps.liveState.streaming}
      />
    </div>
  );
}
