import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, CircleDashed, Loader2, X } from 'lucide-react';
import type { RunDetail, RunStepDetail } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import { useApi } from '../../api/ApiContext';

const LIVE = new Set(['running', 'pending', 'awaiting-approval', 'queued']);
export const isLiveStatus = (s: string): boolean => LIVE.has(s);

function StepIcon({ status }: { status: string }) {
  if (status === 'completed') return <Check className="h-3.5 w-3.5 text-emerald-600" />;
  if (status === 'failed') return <X className="h-3.5 w-3.5 text-red-600" />;
  if (status === 'running') return <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />;
  if (status === 'awaiting-approval') return <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />;
  return <CircleDashed className="h-3.5 w-3.5 text-muted-foreground" />;
}

function Step({ step, defaultOpen }: { step: RunStepDetail; defaultOpen: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const output = step.conclusion ?? step.result;
  return (
    <li className="rounded-lg border border-border bg-card" data-testid={`run-step-${step.index}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-start text-xs cursor-pointer"
      >
        {open ? <ChevronDown className="h-3.5 w-3.5 rtl:rotate-90" /> : <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />}
        <StepIcon status={step.status} />
        <BdiToken>{step.agent}</BdiToken>
        <span className="text-muted-foreground">{step.status}</span>
        <span className="ms-auto flex items-center gap-2 text-muted-foreground" dir="ltr">
          {step.turns !== undefined && <span>{step.turns} {t.runs.turns}</span>}
          {step.costUsd !== undefined && <span>${step.costUsd.toFixed(4)}</span>}
        </span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          {step.events.length > 0 && (
            <div>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t.runs.trail}
              </div>
              <ul dir="ltr" className="max-h-40 space-y-0.5 overflow-auto font-mono text-[11px]">
                {step.events.map((e, i) => (
                  <li key={i} className={cn('flex gap-2', e.error && 'text-red-600')}>
                    <span className="text-muted-foreground">{e.type}</span>
                    <span className="truncate">{e.tool ?? e.text ?? ''}</span>
                    {e.ms !== undefined && <span className="ms-auto text-muted-foreground">{e.ms}ms</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {output && (
            <div>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t.runs.output}
              </div>
              <div dir="auto" className="max-h-60 overflow-auto whitespace-pre-wrap text-xs text-start">
                {output}
              </div>
            </div>
          )}
          {step.events.length === 0 && !output && (
            <p className="text-xs text-muted-foreground">{t.runs.noOutput}</p>
          )}
        </div>
      )}
    </li>
  );
}

export function RunDetailDialog({
  workspaceName,
  runId,
  onClose,
}: {
  workspaceName: string;
  runId: string | null;
  onClose: () => void;
}) {
  const api = useApi();
  const { t } = useI18n();
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!runId || !api) return;
    try {
      const d = await api.flows.getRun({ workspaceName, runId });
      setDetail(d);
      setError(null);
      if (isLiveStatus(d.status)) timer.current = setTimeout(() => void load(), 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  }, [runId, workspaceName, api]);

  useEffect(() => {
    setDetail(null);
    setError(null);
    void load();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);

  const live = detail ? isLiveStatus(detail.status) : false;
  return (
    <Dialog open={runId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={t.runs.title} className="w-[min(94vw,46rem)]" data-testid="run-detail">
        <div className="max-h-[70vh] space-y-3 overflow-y-auto text-start">
          {error && <p className="text-xs text-red-600">{error}</p>}
          {!detail && !error && <p className="text-xs text-muted-foreground">{t.common.loading}</p>}
          {detail && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <BdiToken>{detail.id}</BdiToken>
                {detail.flow && <BdiToken>{detail.flow}</BdiToken>}
                <Badge variant={detail.status === 'completed' ? 'success' : 'warning'}>{detail.status}</Badge>
                {live && (
                  <span className="inline-flex items-center gap-1 text-primary" data-testid="run-live">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    {t.runs.live}
                  </span>
                )}
                {detail.costUsd !== undefined && (
                  <span className="ms-auto" dir="ltr" data-testid="run-cost">
                    ${detail.costUsd.toFixed(4)}
                  </span>
                )}
              </div>
              {detail.summary && (
                <p dir="auto" className="text-sm font-medium">
                  {detail.summary}
                </p>
              )}
              {detail.failure && (
                <LtrBlock className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-700 dark:text-red-300">
                  {detail.failure}
                </LtrBlock>
              )}
              <ol className="space-y-2">
                {detail.steps.map((s) => (
                  <Step
                    key={s.index}
                    step={s}
                    defaultOpen={s.status === 'running' || s.status === 'failed' || s.status === 'awaiting-approval'}
                  />
                ))}
              </ol>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
