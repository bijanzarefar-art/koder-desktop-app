import { useState } from 'react';
import { ChevronDown, ChevronUp, Wrench } from 'lucide-react';
import type { ToolEventRecord } from '@shared/types';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';

export function ToolCallCard({ tool }: { tool: ToolEventRecord }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Wrench className="h-3.5 w-3.5 text-primary shrink-0" />
          <BdiToken>{tool.tool}</BdiToken>
          <span className="text-[11px] text-muted-foreground">
            <BdiToken>{tool.agent}</BdiToken>
          </span>
          {tool.subagent && <Badge variant="secondary">subagent</Badge>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {tool.ms !== undefined && (
            <span className="font-mono text-[11px] text-muted-foreground">{tool.ms}ms</span>
          )}
          <Badge
            variant={
              tool.status === 'error'
                ? 'destructive'
                : tool.status === 'completed'
                  ? 'success'
                  : 'warning'
            }
          >
            {tool.status}
          </Badge>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </div>
      </button>
      {expanded && (tool.inputPreview || tool.outputPreview) && (
        <LtrBlock className="mt-2 space-y-1.5 rounded border border-border bg-card p-2 text-[11px]">
          {tool.inputPreview && (
            <div>
              <span className="font-semibold text-muted-foreground">input: </span>
              <span className="break-all">{tool.inputPreview}</span>
            </div>
          )}
          {tool.outputPreview && (
            <div>
              <span className="font-semibold text-muted-foreground">output: </span>
              <span className="break-all">{tool.outputPreview}</span>
            </div>
          )}
        </LtrBlock>
      )}
    </div>
  );
}
