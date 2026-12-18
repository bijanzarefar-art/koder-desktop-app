import { useCallback, useEffect, useMemo, useState } from 'react';
import { FilePlus2, FileText, Loader2, RefreshCw, Save, Trash2 } from 'lucide-react';
import type { ProjectFileEntry, WorkspaceRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { BdiToken } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input, Textarea } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';

const AREAS = ['root', 'knowledge', 'memory', 'state', 'storage'] as const;

function formatSize(n: number): string {
  return n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;
}

export function ProjectFilesView({ workspace }: { workspace: WorkspaceRecord | null }) {
  const { t } = useI18n();
  const [files, setFiles] = useState<ProjectFileEntry[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [original, setOriginal] = useState('');
  const [editable, setEditable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newPath, setNewPath] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const wsId = workspace?.id ?? null;
  const dirty = selected !== null && editable && content !== original;

  const refresh = useCallback(async () => {
    if (!wsId || !window.koderApi) return;
    try {
      setFiles(await window.koderApi.files.list(wsId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  }, [wsId]);

  useEffect(() => {
    setSelected(null);
    setContent('');
    setOriginal('');
    void refresh();
  }, [refresh]);

  const open = async (path: string) => {
    if (!wsId || !window.koderApi) return;
    if (dirty && !window.confirm(t.files.discard)) return;
    setBusy(true);
    try {
      const res = await window.koderApi.files.read({ workspaceId: wsId, path });
      setSelected(path);
      setContent(res.content);
      setOriginal(res.content);
      setEditable(res.editable);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const save = async (path: string, text: string) => {
    if (!wsId || !window.koderApi) return false;
    setBusy(true);
    try {
      await window.koderApi.files.write({ workspaceId: wsId, path, content: text });
      setOriginal(text);
      setError(null);
      await refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<string, ProjectFileEntry[]>();
    for (const a of AREAS) map.set(a, []);
    for (const f of files) map.get(f.area)?.push(f);
    return map;
  }, [files]);

  if (!workspace) {
    return <p className="text-sm text-muted-foreground text-start">{t.files.noProject}</p>;
  }

  return (
    <div className="space-y-3 text-start" data-testid="project-files">
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="flex min-h-[26rem] gap-3">
        <div className="flex w-64 shrink-0 flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span className="truncate text-xs font-semibold">{workspace.name}</span>
            <div className="flex gap-0.5">
              <Button type="button" size="icon" variant="ghost" aria-label={t.files.newFile} data-testid="new-file-btn" onClick={() => setNewPath('knowledge/')}>
                <FilePlus2 className="h-4 w-4" />
              </Button>
              <Button type="button" size="icon" variant="ghost" aria-label={t.common.refresh} onClick={() => void refresh()}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {AREAS.map((area) => {
              const list = grouped.get(area) ?? [];
              if (area === 'root' && list.length === 0) return null;
              return (
                <div key={area} className="mb-2">
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground" dir="ltr">
                    {area === 'root' ? t.files.projectRoot : `${area}/`}
                  </div>
                  {list.length === 0 && (
                    <div className="px-2 text-[11px] text-muted-foreground">{t.files.empty}</div>
                  )}
                  {list.map((f) => (
                    <button
                      key={f.path}
                      type="button"
                      data-testid={`file-${f.path}`}
                      onClick={() => void open(f.path)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2 py-1 text-start text-xs cursor-pointer',
                        selected === f.path ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-muted',
                      )}
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate" dir="ltr">
                        {area === 'root' ? f.path : f.path.slice(area.length + 1)}
                      </span>
                      <span className="ms-auto shrink-0 text-[10px]" dir="ltr">{formatSize(f.size)}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-border bg-card">
          {selected === null ? (
            <div className="m-auto text-xs text-muted-foreground">{t.files.pick}</div>
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <BdiToken>{selected}</BdiToken>
                {dirty && <span className="text-[11px] text-amber-700 dark:text-amber-300">{t.files.unsaved}</span>}
                <div className="ms-auto flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    data-testid="save-file-btn"
                    disabled={!dirty || busy}
                    onClick={() => void save(selected, content)}
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{t.common.save}</span>
                  </Button>
                  {selected !== 'AGENTS.md' && (
                    <Button type="button" size="sm" variant="outline" data-testid="delete-file-btn" onClick={() => setConfirmDelete(true)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
              {editable ? (
                <Textarea
                  dir="auto"
                  data-testid="file-editor"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  spellCheck={false}
                  className="min-h-0 flex-1 resize-none rounded-none border-0 font-mono text-xs focus-visible:ring-0"
                />
              ) : (
                <div className="m-auto text-xs text-muted-foreground">{t.files.notEditable}</div>
              )}
            </>
          )}
        </div>
      </div>

      <Dialog open={newPath !== null} onOpenChange={(o) => !o && setNewPath(null)}>
        <DialogContent title={t.files.newFile}>
          <p className="mb-2 text-xs text-muted-foreground text-start">{t.files.newHint}</p>
          <Input dir="ltr" data-testid="new-file-input" value={newPath ?? ''} onChange={(e) => setNewPath(e.target.value)} />
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNewPath(null)}>{t.common.cancel}</Button>
            <Button
              type="button"
              data-testid="create-file-btn"
              disabled={!newPath || newPath.endsWith('/')}
              onClick={async () => {
                const p = newPath;
                if (!p) return;
                if (await save(p, '')) {
                  setNewPath(null);
                  await open(p);
                }
              }}
            >
              {t.files.create}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent title={t.files.deleteTitle}>
          <p className="mb-4 text-sm text-muted-foreground text-start">
            {t.files.deleteBody} <BdiToken>{selected ?? ''}</BdiToken>
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>{t.common.cancel}</Button>
            <Button
              type="button"
              variant="destructive"
              data-testid="confirm-delete-file-btn"
              onClick={async () => {
                if (!wsId || !selected || !window.koderApi) return;
                try {
                  await window.koderApi.files.remove({ workspaceId: wsId, path: selected });
                  setSelected(null);
                  setContent('');
                  setOriginal('');
                  await refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Failed');
                }
                setConfirmDelete(false);
              }}
            >
              {t.common.delete}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
