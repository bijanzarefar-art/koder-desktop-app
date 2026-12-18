import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import { filterPalette, type PaletteItem } from '@renderer/lib/comforts';

export function CommandPalette({ open, onOpenChange, items }: { open: boolean; onOpenChange: (open: boolean) => void; items: PaletteItem[] }) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => filterPalette(items, query).slice(0, 50), [items, query]);
  const current = Math.min(index, Math.max(0, shown.length - 1));

  useEffect(() => {
    if (!open) {
      setQuery('');
      setIndex(0);
    }
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [current, shown]);

  const choose = (item: PaletteItem | undefined) => {
    if (!item) return;
    onOpenChange(false);
    item.run();
  };

  let lastGroup = '';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t.palette.title}>
        <div className="flex items-center gap-2 rounded-lg border border-input px-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            dir="auto"
            data-testid="palette-input"
            value={query}
            placeholder={t.palette.placeholder}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((current + 1) % Math.max(1, shown.length)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((current - 1 + shown.length) % Math.max(1, shown.length)); }
              else if (e.key === 'Enter') { e.preventDefault(); choose(shown[current]); }
            }}
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </div>
        <div ref={listRef} role="listbox" className="mt-2 max-h-80 overflow-y-auto" data-testid="palette-list">
          {shown.length === 0 && <p className="p-3 text-xs text-muted-foreground text-start">{t.palette.none}</p>}
          {shown.map((it, i) => {
            const header = it.group !== lastGroup;
            lastGroup = it.group;
            return (
              <div key={it.id}>
                {header && <div className="px-2 pb-1 pt-2 text-[11px] font-semibold text-muted-foreground text-start">{it.group}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === current}
                  data-active={i === current}
                  data-testid={`palette-item-${it.id}`}
                  onMouseMove={() => setIndex(i)}
                  onClick={() => choose(it)}
                  className={cn('block w-full truncate rounded-md px-2 py-1.5 text-start text-sm cursor-pointer', i === current ? 'bg-accent' : 'hover:bg-muted')}
                  dir="auto"
                >
                  {it.label}
                </button>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
