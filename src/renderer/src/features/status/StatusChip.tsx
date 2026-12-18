import { useState } from 'react';
import { AlertTriangle, CircleDollarSign, Loader2 } from 'lucide-react';
import type { SessionRecord, StatusSnapshot } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Popover } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';

export function formatUsd(n: number): string {
  return `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
}

/** Header chip: how many chats run or wait, the cost so far; click for each chat and the budget. */
export function StatusChip({
  status,
  sessions,
  onOpenSession,
  onBudgetChange,
}: {
  status: StatusSnapshot;
  sessions: SessionRecord[];
  onOpenSession: (id: string) => void;
  onBudgetChange: (usd: number | null) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const busy = status.running > 0 || status.waiting > 0;
  const titleOf = (id: string) => sessions.find((s) => s.id === id)?.title ?? id.slice(0, 8);

  return (
    <Popover
      align="end"
      side="bottom"
      className="w-72 p-3"
      panelTestId="status-popover"
      trigger={({ toggle }) => (
        <button
          type="button"
          data-testid="status-chip"
          onClick={toggle}
          className={cn(
            'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs cursor-pointer',
            status.waiting > 0
              ? 'border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              : 'border-border bg-card text-muted-foreground hover:text-foreground',
          )}
        >
          {status.running > 0 && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
          {status.waiting > 0 && <AlertTriangle className="h-3.5 w-3.5" />}
          {busy ? (
            <span data-testid="status-counts">
              {t.status.running.replace('{n}', String(status.running))}
              {status.waiting > 0 && ` · ${t.status.waiting.replace('{n}', String(status.waiting))}`}
            </span>
          ) : (
            <span>{t.status.idle}</span>
          )}
          <span className="inline-flex items-center gap-1 border-s border-border ps-2" dir="ltr">
            <CircleDollarSign className="h-3.5 w-3.5" />
            <span data-testid="status-cost">{formatUsd(status.costUsd)}</span>
          </span>
        </button>
      )}
    >
      <div className="space-y-3 text-start">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t.status.chats}
        </div>
        {status.sessions.filter((s) => s.state !== 'idle').length === 0 ? (
          <p className="text-xs text-muted-foreground">{t.status.nothingRunning}</p>
        ) : (
          <ul className="space-y-1">
            {status.sessions
              .filter((s) => s.state !== 'idle')
              .map((s) => (
                <li key={s.sessionId}>
                  <button
                    type="button"
                    onClick={() => onOpenSession(s.sessionId)}
                    className="w-full rounded-lg px-2 py-1.5 text-start text-xs hover:bg-accent cursor-pointer"
                  >
                    <div className="truncate font-medium">{titleOf(s.sessionId)}</div>
                    <div className="truncate text-muted-foreground" dir="auto">
                      {s.state === 'waiting' ? t.status.needsApproval : s.msg}
                    </div>
                  </button>
                </li>
              ))}
          </ul>
        )}
        <div className="space-y-1.5 border-t border-border pt-3">
          <label className="text-xs font-medium" htmlFor="budget-input">
            {t.status.budget}
          </label>
          <div className="flex gap-2">
            <Input
              id="budget-input"
              dir="ltr"
              inputMode="decimal"
              data-testid="budget-input"
              placeholder={status.budgetUsd === null ? '5.00' : String(status.budgetUsd)}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              data-testid="budget-save-btn"
              onClick={() => {
                const n = Number(draft);
                if (draft.trim() !== '' && Number.isFinite(n) && n >= 0) {
                  onBudgetChange(n === 0 ? null : n);
                  setDraft('');
                }
              }}
            >
              {t.common.save}
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">{t.status.budgetHint}</p>
        </div>
      </div>
    </Popover>
  );
}

export function BudgetBar({ status }: { status: StatusSnapshot }) {
  const { t } = useI18n();
  if (status.budgetLevel !== 'near' && status.budgetLevel !== 'over') return null;
  const over = status.budgetLevel === 'over';
  return (
    <div
      role="alert"
      data-testid="budget-bar"
      className={cn(
        'flex items-center gap-2 border-b px-5 py-2 text-xs text-start',
        over
          ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
          : 'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200',
      )}
    >
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span>
        {(over ? t.status.budgetOver : t.status.budgetNear)
          .replace('{cost}', formatUsd(status.costUsd))
          .replace('{budget}', formatUsd(status.budgetUsd ?? 0))}
      </span>
    </div>
  );
}
