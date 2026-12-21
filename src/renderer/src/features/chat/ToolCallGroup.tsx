import { useState } from 'react';
import { ChevronDown, ChevronUp, Wrench } from 'lucide-react';
import type { ToolEventRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { ToolCallCard } from './ToolCallCard';

/**
 * The tools koder ran for one message: one summary line, closed until opened ("7 tools ran").
 * Failures are counted on the line so a turn that went wrong is still visible at a glance.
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
  const inProgress = running || tools.some((tool) => tool.status === 'running');
  const summary = (inProgress ? t.chat.toolsRunning : t.chat.toolsSummary).replace(
    '{n}',
    String(tools.length),
  );

  return (
    <div className="mb-3" data-testid="tool-group">
      <button
        type="button"
        data-testid="tool-group-toggle"
        aria-expanded={open}
        aria-label={open ? t.chat.hideTools : t.chat.showTools}
        title={open ? t.chat.hideTools : t.chat.showTools}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <Wrench className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span>{summary}</span>
          {failed > 0 && (
            <Badge variant="destructive">{t.chat.toolsFailed.replace('{n}', String(failed))}</Badge>
          )}
        </span>
        {open ? <ChevronUp className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
      </button>
      {open && (
        <div className="mt-1.5 space-y-1.5">
          {tools.map((tool) => (
            <ToolCallCard key={tool.id} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
}
