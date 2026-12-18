import { useEffect, useRef, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { useI18n } from '@renderer/i18n/I18nContext';

/** A conversation title that turns into a text box: Enter saves, Esc cancels, double-click starts. */
export function InlineRename({
  value,
  onRename,
  onOpen,
  startSignal,
  testId,
}: {
  value: string;
  onRename: (title: string) => void | Promise<void>;
  onOpen: () => void;
  /** Changing this number starts editing from outside. */
  startSignal?: number;
  testId: string;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);

  const start = () => {
    setDraft(value);
    setEditing(true);
  };
  useEffect(() => {
    if (startSignal) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startSignal]);
  useEffect(() => {
    if (editing) ref.current?.select();
  }, [editing]);

  const commit = () => {
    const title = draft.trim();
    setEditing(false);
    if (title && title !== value) void onRename(title.slice(0, 120));
  };

  if (editing) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <input
          ref={ref}
          data-testid={`${testId}-input`}
          dir="auto"
          autoFocus
          maxLength={120}
          value={draft}
          aria-label={t.sidebar.rename}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="h-6 min-w-0 flex-1 rounded border border-primary/50 bg-background px-1.5 text-xs text-foreground outline-none"
        />
        <button type="button" aria-label={t.common.confirm} data-testid={`${testId}-save`} onClick={commit} className="cursor-pointer text-primary">
          <Check className="h-3.5 w-3.5" />
        </button>
        <button type="button" aria-label={t.common.cancel} onClick={() => setEditing(false)} className="cursor-pointer text-muted-foreground">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        dir="auto"
        data-testid={testId}
        onClick={onOpen}
        onDoubleClick={start}
        className="min-w-0 flex-1 truncate text-start cursor-pointer"
      >
        {value}
      </button>
      <button
        type="button"
        aria-label={t.sidebar.rename}
        title={t.sidebar.rename}
        data-testid={`${testId}-rename`}
        onClick={start}
        className="cursor-pointer text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
      >
        <Pencil className="h-3 w-3" />
      </button>
    </>
  );
}
