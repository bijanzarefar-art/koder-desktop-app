import { useState } from 'react';
import { CheckCircle2, FileDiff, RotateCcw, X } from 'lucide-react';
import type { PendingDiffBundle } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { cn } from '@renderer/lib/utils';

interface DiffApprovalDrawerProps {
  open: boolean;
  diffBundle: PendingDiffBundle | null;
  onClose: () => void;
  onApprove: (sessionId: string) => void;
  onReject: (sessionId: string) => void;
  /** Reject waits for the turn: koder is writing in the same folder. */
  turnRunning?: boolean;
  /** Why the last approve or reject did not go through. */
  error?: string | null;
}

export function DiffApprovalDrawer({
  open,
  diffBundle,
  onClose,
  onApprove,
  onReject,
  turnRunning = false,
  error = null,
}: DiffApprovalDrawerProps) {
  const { t } = useI18n();
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (!open) return null;

  const files = diffBundle?.files ?? [];
  const activeFile = files[Math.min(selectedIndex, Math.max(0, files.length - 1))] ?? null;

  return (
    <aside
      data-testid="diff-approval-drawer"
      className="fixed inset-y-0 end-0 z-40 flex w-[min(92vw,42rem)] flex-col border-s border-border bg-card shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <FileDiff className="h-4 w-4 text-primary shrink-0" />
          <h2 className="truncate text-sm font-semibold text-start">{t.code.diffDrawerTitle}</h2>
          {diffBundle && (
            <Badge variant="outline">
              {diffBundle.isGitRepo ? t.code.gitMode : t.code.snapshotMode}
            </Badge>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label={t.common.close}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {!diffBundle || files.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
          {t.code.noPendingDiffs}
        </div>
      ) : (
        <>
          <div className="flex gap-1.5 overflow-x-auto border-b border-border bg-muted/40 px-4 py-2">
            {files.map((file, idx) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors',
                  idx === selectedIndex
                    ? 'border-primary bg-card text-foreground shadow-xs'
                    : 'border-border bg-transparent text-muted-foreground hover:bg-card/60',
                )}
              >
                <BdiToken className="bg-transparent p-0">{file.path}</BdiToken>
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  +{file.additions}
                </span>
                <span className="font-mono text-[11px] text-red-600 dark:text-red-400">
                  -{file.deletions}
                </span>
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-auto bg-stone-950 p-4 text-stone-100">
            {activeFile && (
              <LtrBlock className="space-y-0.5 text-xs">
                {activeFile.patch.split('\n').map((line, i) => {
                  const isAdd = line.startsWith('+') && !line.startsWith('+++');
                  const isDel = line.startsWith('-') && !line.startsWith('---');
                  const isHunk = line.startsWith('@@');
                  return (
                    <div
                      key={i}
                      className={cn(
                        'whitespace-pre px-2 py-0.5 font-mono',
                        isAdd && 'bg-emerald-950/60 text-emerald-300',
                        isDel && 'bg-red-950/60 text-red-300',
                        isHunk && 'bg-sky-950/50 text-sky-300',
                      )}
                    >
                      {line || ' '}
                    </div>
                  );
                })}
              </LtrBlock>
            )}
          </div>

          {error && (
            <p role="alert" className="border-t border-border px-4 py-2 text-xs text-red-600 text-start">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-3">
            <BdiToken className="max-w-64 truncate text-[11px]">{diffBundle.projectPath}</BdiToken>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                data-testid="reject-diff-btn"
                disabled={turnRunning}
                onClick={() => onReject(diffBundle.sessionId)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.code.rejectAndRevert}</span>
              </Button>
              <Button
                type="button"
                data-testid="approve-diff-btn"
                disabled={turnRunning}
                onClick={() => onApprove(diffBundle.sessionId)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t.code.approveAndApply}</span>
              </Button>
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
