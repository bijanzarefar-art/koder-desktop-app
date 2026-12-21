import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { ToolEventRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { cn } from '@renderer/lib/utils';
import { toolSummary } from '@renderer/lib/tool-summary';
import { ToolCallCard } from './ToolCallCard';

/**
 * The tool calls and commands of one turn, in the shape Claude Desktop uses: one quiet line —
 * "7 tools ran", or "Running: Bash(npm test)" while working — that breathes dim ↔ bright while the
 * turn runs and opens (drill-down) into every tool call, each itself expandable to its input/output.
 */
export function ToolCallGroup({
  tools,
  running = false,
}: {
  tools: ToolEventRecord[];
  running?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (tools.length === 0) return null;

  const failed = tools.filter((tool) => tool.status === 'error').length;
  const active = [...tools].reverse().find((tool) => tool.status === 'running');
  const inProgress = running || Boolean(active);
  const summary = inProgress
    ? active
      ? t.chat.toolsRunningLabel.replace('{tool}', toolSummary(active))
      : t.chat.toolsRunning.replace('{n}', String(tools.length))
    : t.chat.toolsSummary.replace('{n}', String(tools.length));

  return (
    <div className="mb-2" data-testid="tool-group">
      <button
        type="button"
        data-testid="tool-group-toggle"
        aria-expanded={open}
        aria-label={open ? t.chat.hideTools : t.chat.showTools}
        title={open ? t.chat.hideTools : t.chat.showTools}
        onClick={() => setOpen((v) => !v)}
        className="group flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-start text-[13px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
      >
        <span className="flex min-w-0 items-center gap-2">
          {inProgress && (
            <span className="inline-flex shrink-0 items-center gap-0.5" aria-hidden>
              <span className="tool-dot h-1 w-1 rounded-full bg-primary" />
              <span className="tool-dot h-1 w-1 rounded-full bg-primary" style={{ animationDelay: '0.15s' }} />
              <span className="tool-dot h-1 w-1 rounded-full bg-primary" style={{ animationDelay: '0.3s' }} />
            </span>
          )}
          <bdi className={cn('truncate', inProgress ? 'tool-breathe text-foreground' : 'text-muted-foreground')}>
            {summary}
          </bdi>
          {failed > 0 && (
            <span className="shrink-0 text-[11px] font-medium text-destructive">
              {t.chat.toolsFailed.replace('{n}', String(failed))}
            </span>
          )}
        </span>
        <ChevronRight
          className={cn(
            'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
            open ? 'rotate-90' : 'rtl:rotate-180',
          )}
          aria-hidden
        />
      </button>
      {open && (
        <div className="ms-1 mt-1 space-y-0.5 border-s border-border ps-1.5">
          {tools.map((tool) => (
            <ToolCallCard key={tool.id} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
}
