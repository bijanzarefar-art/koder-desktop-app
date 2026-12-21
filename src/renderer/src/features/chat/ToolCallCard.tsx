import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { ToolEventRecord } from '@shared/types';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';
import { cn } from '@renderer/lib/utils';
import { toolSummary } from '@renderer/lib/tool-summary';

/**
 * One tool call as a quiet single line, Claude Desktop style — `Bash(npm test)`, `Read(src/app.ts)` —
 * with its status mark and time. Clicking opens the raw input/output; a running tool has a blinking dot.
 */
export function ToolCallCard({ tool }: { tool: ToolEventRecord }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetails = Boolean(tool.inputPreview || tool.outputPreview);
  const summary = toolSummary(tool);

  return (
    <div data-testid={`tool-${tool.tool}`} className="text-xs">
      <button
        type="button"
        disabled={!hasDetails}
        aria-expanded={hasDetails ? expanded : undefined}
        onClick={() => setExpanded((prev) => !prev)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-start text-muted-foreground',
          hasDetails && 'hover:bg-muted/60 hover:text-foreground cursor-pointer',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {tool.status === 'completed' && (
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          )}
          {tool.status === 'error' && <X className="h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden />}
          {tool.status === 'running' && (
            <span className="tool-dot h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
          )}
          <span className="sr-only">{tool.status}</span>
          <bdi className="truncate text-foreground/80">{summary}</bdi>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {tool.ms !== undefined && (
            <span className="font-mono text-[11px] text-muted-foreground">{tool.ms}ms</span>
          )}
          {hasDetails &&
            (expanded ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
            ))}
        </span>
      </button>
      {expanded && (
        <LtrBlock className="mx-2 mb-1.5 mt-1 space-y-1.5 rounded-lg border border-border bg-muted/40 p-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <BdiToken>{tool.tool}</BdiToken>
            <BdiToken>{tool.agent}</BdiToken>
            {tool.subagent && <BdiToken>subagent</BdiToken>}
            <span>{tool.status}</span>
            {tool.ms !== undefined && <span>{tool.ms}ms</span>}
          </div>
          {tool.inputPreview && (
            <div>
              <span className="font-semibold text-muted-foreground">input: </span>
              <span className="whitespace-pre-wrap break-all">{tool.inputPreview}</span>
            </div>
          )}
          {tool.outputPreview && (
            <div>
              <span className="font-semibold text-muted-foreground">output: </span>
              <span className="whitespace-pre-wrap break-all">{tool.outputPreview}</span>
            </div>
          )}
        </LtrBlock>
      )}
    </div>
  );
}
