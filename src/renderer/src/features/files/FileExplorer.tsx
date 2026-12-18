import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, ChevronRight, File as FileIcon, Folder, FolderInput, FolderOpen, FolderSearch, Loader2, RefreshCw, Undo2 } from 'lucide-react';
import type { BrowseEntry, BrowsePreview, FolderTarget } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { cn } from '@renderer/lib/utils';
import { useApi } from '../../api/ApiContext';

type Level = { entries: BrowseEntry[]; truncated: boolean } | { error: string } | 'loading';

const sizeText = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const joinPath = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);

/**
 * A read-only look at the folder the open conversation works in: folders open one level at a time, a file shows its
 * start as text. Editing stays with koder and the terminal; "Show in Finder" opens the real folder.
 */
export function FileExplorer({ target: home }: { target: FolderTarget | null }) {
  const api = useApi();
  const { t } = useI18n();
  // Where the person went from the open conversation's folder (up, or a folder they chose); null while at home.
  const [moved, setMoved] = useState<FolderTarget | null>(null);
  const [rootPath, setRootPath] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const homeKey = home ? `${home.kind}:${home.id}` : '';
  useEffect(() => setMoved(null), [homeKey]);
  const target = moved ?? home;
  const [levels, setLevels] = useState<Record<string, Level>>({});
  const [open, setOpen] = useState<Set<string>>(new Set(['']));
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<BrowsePreview | { error: string } | 'loading' | null>(null);
  // Answers that arrive after the folder changed are ignored.
  const generation = useRef(0);
  const targetKey = target ? `${target.kind}:${target.id}` : '';

  const load = useCallback(
    async (dir: string, gen: number) => {
      if (!api || !target) return;
      setLevels((l) => ({ ...l, [dir]: 'loading' }));
      try {
        const res = await api.folders.list(target, dir);
        if (gen === generation.current) {
          setLevels((l) => ({ ...l, [dir]: res }));
          if (dir === '') setRootPath(res.root);
        }
      } catch (e) {
        if (gen === generation.current) setLevels((l) => ({ ...l, [dir]: { error: e instanceof Error ? e.message : String(e) } }));
      }
    },
    // The target is read through its key, so a new object for the same folder does not reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, targetKey],
  );

  useEffect(() => {
    generation.current += 1;
    setLevels({});
    setOpen(new Set(['']));
    setSelected(null);
    setPreview(null);
    setRootPath(null);
    setMoveError(null);
    if (target) void load('', generation.current);
  }, [targetKey, load, target]);

  const toggleDir = (dir: string) => {
    const next = new Set(open);
    if (next.has(dir)) next.delete(dir);
    else {
      next.add(dir);
      if (!levels[dir] || (typeof levels[dir] === 'object' && 'error' in (levels[dir] as object))) void load(dir, generation.current);
    }
    setOpen(next);
  };

  const pick = async (file: string) => {
    if (!api || !target) return;
    const gen = generation.current;
    setSelected(file);
    setPreview('loading');
    try {
      const res = await api.folders.preview(target, file);
      if (gen === generation.current) setPreview(res);
    } catch (e) {
      if (gen === generation.current) setPreview({ error: e instanceof Error ? e.message : String(e) });
    }
  };

  const refresh = () => {
    generation.current += 1;
    const gen = generation.current;
    const dirs = [...open];
    setLevels({});
    for (const d of dirs) void load(d, gen);
    if (selected) void pick(selected);
  };

  const goUp = async () => {
    if (!api || !target) return;
    try {
      const res = await api.folders.parent(target);
      if (res) setMoved(res.target);
    } catch (e) {
      setMoveError(e instanceof Error ? e.message : String(e));
    }
  };
  const choose = async () => {
    if (!api || !target) return;
    try {
      const res = await api.folders.pick(target);
      if (res) setMoved(res.target);
    } catch (e) {
      setMoveError(e instanceof Error ? e.message : String(e));
    }
  };

  const showInFinder = (rel: string) => {
    if (api && target) void api.folders.open(target, rel).catch(() => undefined);
  };

  const renderLevel = (dir: string, depth: number): React.ReactNode => {
    const level = levels[dir];
    const pad = { paddingInlineStart: 8 + depth * 14 };
    if (!level || level === 'loading') {
      return (
        <div style={pad} className="flex items-center gap-1.5 py-1 text-[11px] text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
        </div>
      );
    }
    if ('error' in level) {
      return (
        <div style={pad} dir="auto" role="alert" className="py-1 pe-2 text-start text-[11px] text-destructive">
          {level.error}
        </div>
      );
    }
    if (level.entries.length === 0) {
      return (
        <div style={pad} className="py-1 text-start text-[11px] text-muted-foreground">
          {t.code.explorerEmptyFolder}
        </div>
      );
    }
    return (
      <>
        {level.entries.map((e) => {
          const rel = joinPath(dir, e.name);
          if (e.kind === 'dir') {
            const isOpen = open.has(rel);
            return (
              <div key={rel}>
                <button
                  type="button"
                  data-testid={`explorer-dir-${rel}`}
                  aria-expanded={isOpen}
                  style={pad}
                  onClick={() => toggleDir(rel)}
                  className="flex w-full cursor-pointer items-center gap-1 py-0.5 pe-2 text-start text-xs hover:bg-muted"
                >
                  {isOpen ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0 rtl:rotate-180" />}
                  {isOpen ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-primary" /> : <Folder className="h-3.5 w-3.5 shrink-0 text-primary" />}
                  <bdi className="truncate">{e.name}</bdi>
                </button>
                {isOpen && renderLevel(rel, depth + 1)}
              </div>
            );
          }
          return (
            <button
              key={rel}
              type="button"
              data-testid={`explorer-file-${rel}`}
              style={{ paddingInlineStart: 8 + depth * 14 + 16 }}
              onClick={() => void pick(rel)}
              onDoubleClick={() => showInFinder(rel)}
              title={`${rel} · ${sizeText(e.size)}`}
              className={cn(
                'flex w-full cursor-pointer items-center gap-1.5 py-0.5 pe-2 text-start text-xs hover:bg-muted',
                selected === rel && 'bg-accent font-medium',
              )}
            >
              <FileIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <bdi className="truncate">{e.name}</bdi>
            </button>
          );
        })}
        {level.truncated && <div style={pad} className="py-1 text-start text-[11px] text-muted-foreground">{t.code.explorerTruncatedList}</div>}
      </>
    );
  };

  if (!target) {
    return <div data-testid="explorer-none" dir="auto" className="p-4 text-start text-xs text-muted-foreground">{t.code.explorerNoTarget}</div>;
  }

  return (
    <div data-testid="file-explorer" className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-1 border-b border-border px-2 py-1">
        <span className="truncate text-xs font-semibold">{t.code.explorer}</span>
        <div className="flex items-center gap-0.5">
          {moved && (
            <button
              type="button"
              data-testid="explorer-home-btn"
              aria-label={t.code.explorerHome}
              title={t.code.explorerHome}
              onClick={() => setMoved(null)}
              className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Undo2 className="h-3.5 w-3.5 rtl:-scale-x-100" />
            </button>
          )}
          <button
            type="button"
            data-testid="explorer-up-btn"
            aria-label={t.code.explorerUp}
            title={t.code.explorerUp}
            onClick={() => void goUp()}
            className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="explorer-choose-btn"
            aria-label={t.code.explorerChoose}
            title={t.code.explorerChoose}
            onClick={() => void choose()}
            className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <FolderInput className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="explorer-refresh-btn"
            aria-label={t.code.explorerRefresh}
            title={t.code.explorerRefresh}
            onClick={refresh}
            className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="explorer-reveal-btn"
            aria-label={t.sidebar.openFolder}
            title={t.sidebar.openFolder}
            onClick={() => showInFinder(selected ?? '')}
            className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <FolderSearch className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {rootPath && (
        <div dir="ltr" title={rootPath} data-testid="explorer-root" className="truncate border-b border-border bg-muted/40 px-2 py-1 text-start font-mono text-[11px] text-muted-foreground" style={{ unicodeBidi: 'isolate' }}>
          {rootPath}
        </div>
      )}
      {moveError && <div role="alert" dir="auto" className="px-2 py-1 text-start text-[11px] text-destructive">{moveError}</div>}
      <div dir="ltr" data-testid="explorer-tree" className="min-h-0 flex-1 overflow-y-auto py-1" style={{ unicodeBidi: 'isolate' }}>
        {renderLevel('', 0)}
      </div>

      {selected && (
        <div className="flex max-h-[45%] min-h-[30%] flex-col border-t border-border" data-testid="explorer-preview">
          <div dir="ltr" title={selected} className="truncate border-b border-border bg-muted/40 px-2 py-1 text-start font-mono text-[11px] text-muted-foreground" style={{ unicodeBidi: 'isolate' }}>
            {selected}
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            {preview === 'loading' || preview === null ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
            ) : 'error' in preview ? (
              <div dir="auto" role="alert" className="text-start text-[11px] text-destructive">{preview.error}</div>
            ) : preview.kind === 'binary' ? (
              <div className="text-start text-[11px] text-muted-foreground">{t.code.explorerBinary.replace('{size}', sizeText(preview.size))}</div>
            ) : (
              <>
                <pre dir="ltr" data-testid="explorer-preview-text" className="whitespace-pre font-mono text-[11px] leading-relaxed" style={{ unicodeBidi: 'isolate' }}>
                  {preview.content}
                </pre>
                {preview.truncated && <div className="mt-1 text-start text-[11px] text-muted-foreground">{t.code.explorerTruncatedFile}</div>}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
