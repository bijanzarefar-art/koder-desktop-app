import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FlaskConical, History, Loader2, Play, Plus, RefreshCw, Save, XCircle } from 'lucide-react';
import type { EvalFileSummary, EvalRunResult, WorkspaceRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input, Textarea } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';

export function EvalsView({ workspace }: { workspace: WorkspaceRecord | null }) {
  const { t } = useI18n();
  const [evals, setEvals] = useState<EvalFileSummary[]>([]);
  const [selected, setSelected] = useState<EvalFileSummary | null>(null);
  const [content, setContent] = useState('');
  const [original, setOriginal] = useState('');
  const [editing, setEditing] = useState(false);
  const [running, setRunning] = useState<'run' | 'last' | null>(null);
  const [result, setResult] = useState<EvalRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRun, setConfirmRun] = useState(false);
  const [draft, setDraft] = useState<{ name: string; agent: string } | null>(null);

  const wsId = workspace?.id ?? null;
  const dirty = editing && content !== original;

  const refresh = useCallback(async () => {
    if (!wsId || !window.koderApi) return;
    try {
      const list = await window.koderApi.evals.list(wsId);
      setEvals(list);
      setSelected((cur) => (cur ? (list.find((e) => e.path === cur.path) ?? null) : null));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  }, [wsId]);

  useEffect(() => {
    setSelected(null);
    setResult(null);
    setEditing(false);
    void refresh();
  }, [refresh]);

  const pick = async (ev: EvalFileSummary) => {
    if (dirty && !window.confirm(t.agents.discard)) return;
    setSelected(ev);
    setResult(null);
    setEditing(false);
    if (wsId && window.koderApi) {
      try {
        const text = await window.koderApi.evals.read({ workspaceId: wsId, path: ev.path });
        setContent(text);
        setOriginal(text);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed');
      }
    }
  };

  const run = async (lastOnly: boolean) => {
    if (!wsId || !selected || !window.koderApi) return;
    setRunning(lastOnly ? 'last' : 'run');
    setResult(null);
    try {
      setResult(await window.koderApi.evals.run({ workspaceId: wsId, name: selected.file, lastOnly }));
    } catch (e) {
      setResult({ ok: false, error: true, cases: [], output: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setRunning(null);
    }
  };

  const save = async () => {
    if (!wsId || !selected || !window.koderApi) return;
    try {
      await window.koderApi.evals.write({ workspaceId: wsId, path: selected.path, content });
      setOriginal(content);
      setError(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  };

  const create = async () => {
    if (!wsId || !draft || !window.koderApi) return;
    try {
      const res = await window.koderApi.evals.create({ workspaceId: wsId, name: draft.name, agent: draft.agent });
      setDraft(null);
      await refresh();
      const list = await window.koderApi.evals.list(wsId);
      const made = list.find((e) => e.path === res.path);
      if (made) {
        await pick(made);
        setEditing(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  };

  const openDraft = async () => {
    let agent = '';
    try {
      if (wsId && window.koderApi) agent = (await window.koderApi.agents.list(wsId))[0]?.folder ?? '';
    } catch {
      /* the person can type the agent */
    }
    setDraft({ name: '', agent });
  };

  const statusByCase = useMemo(() => new Map(result?.cases.map((c) => [c.name.toLowerCase(), c.status]) ?? []), [result]);
  const passed = result?.cases.filter((c) => c.status === 'pass').length ?? 0;

  if (!workspace) return <p className="text-sm text-muted-foreground text-start">{t.files.noProject}</p>;

  return (
    <div className="space-y-3 text-start" data-testid="evals-view">
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="flex min-h-[26rem] gap-3">
        <div className="flex w-64 shrink-0 flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span className="text-xs font-semibold">{t.evals.list}</span>
            <div className="flex gap-0.5">
              <Button type="button" size="icon" variant="ghost" aria-label={t.evals.newEval} data-testid="new-eval-btn" onClick={() => void openDraft()}>
                <Plus className="h-4 w-4" />
              </Button>
              <Button type="button" size="icon" variant="ghost" aria-label={t.common.refresh} onClick={() => void refresh()}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
            {evals.length === 0 && <p className="p-2 text-xs text-muted-foreground">{t.evals.none}</p>}
            {evals.map((e) => (
              <button
                key={e.path}
                type="button"
                data-testid={`eval-${e.file}`}
                onClick={() => void pick(e)}
                className={cn('flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-start cursor-pointer', selected?.path === e.path ? 'bg-accent' : 'hover:bg-muted')}
              >
                <span className="flex items-center gap-1.5 text-xs font-medium">
                  <FlaskConical className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate" dir="ltr">{e.name}</span>
                </span>
                <span className="text-[11px] text-muted-foreground" dir="ltr">
                  {e.target ? `${e.targetKind}: ${e.target} · ` : ''}{e.cases.length} {t.evals.cases}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-border bg-card">
          {!selected ? (
            <div className="m-auto text-xs text-muted-foreground">{t.evals.pick}</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
                <BdiToken>{selected.path}</BdiToken>
                {selected.trigger && <Badge variant="outline">{selected.trigger}</Badge>}
                <div className="ms-auto flex flex-wrap gap-1.5">
                  <Button type="button" size="sm" variant="outline" data-testid="eval-edit-btn" onClick={() => setEditing((v) => !v)}>
                    {editing ? t.evals.cases : t.evals.edit}
                  </Button>
                  {editing && (
                    <Button type="button" size="sm" data-testid="eval-save-btn" disabled={!dirty} onClick={() => void save()}>
                      <Save className="h-3.5 w-3.5" />
                      <span>{t.common.save}</span>
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="outline" data-testid="eval-last-btn" disabled={running !== null} onClick={() => void run(true)}>
                    {running === 'last' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <History className="h-3.5 w-3.5" />}
                    <span>{t.evals.latest}</span>
                  </Button>
                  <Button type="button" size="sm" data-testid="eval-run-btn" disabled={!selected.runnable || running !== null || dirty} onClick={() => setConfirmRun(true)}>
                    {running === 'run' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{t.evals.run}</span>
                  </Button>
                </div>
              </div>

              {editing ? (
                <Textarea
                  dir="auto"
                  data-testid="eval-editor"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  spellCheck={false}
                  className="min-h-[14rem] flex-1 resize-none rounded-none border-0 font-mono text-xs focus-visible:ring-0"
                />
              ) : (
                <ul className="space-y-1 p-3">
                  {!selected.runnable && <li className="text-xs text-muted-foreground">{t.evals.notRunnable}</li>}
                  {selected.cases.map((c) => {
                    const st = statusByCase.get(c.name.toLowerCase());
                    return (
                      <li key={c.name} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs" data-testid={`case-${c.name}`}>
                        {st === 'pass' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : st === 'fail' ? <XCircle className="h-4 w-4 text-red-600" /> : <FlaskConical className="h-4 w-4 text-muted-foreground" />}
                        <span dir="auto" className="flex-1 text-start">{c.name}</span>
                        <span className="text-muted-foreground">{c.checks} {t.evals.checks}</span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {result && (
                <div className="border-t border-border p-3" data-testid="eval-result">
                  <div className={cn('mb-1.5 flex items-center gap-1.5 text-sm font-medium', result.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300')}>
                    {result.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                    <span data-testid="eval-verdict">
                      {result.error ? t.evals.couldNotRun : result.ok ? t.evals.passed : t.evals.failed}
                      {result.cases.length > 0 && ` · ${passed}/${result.cases.length}`}
                    </span>
                  </div>
                  <LtrBlock className="max-h-48 overflow-auto whitespace-pre-wrap">{result.output || '—'}</LtrBlock>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Dialog open={confirmRun} onOpenChange={setConfirmRun}>
        <DialogContent title={t.evals.confirmTitle}>
          <p className="mb-4 text-sm text-muted-foreground text-start">{t.evals.confirmBody}</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmRun(false)}>{t.common.cancel}</Button>
            <Button type="button" data-testid="eval-confirm-run-btn" onClick={() => { setConfirmRun(false); void run(false); }}>
              {t.evals.run}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent title={t.evals.newEval}>
          <div className="space-y-2">
            <Input dir="ltr" data-testid="new-eval-name" placeholder="writer-quality" value={draft?.name ?? ''} onChange={(e) => setDraft((d) => d && { ...d, name: e.target.value })} />
            <Input dir="ltr" data-testid="new-eval-agent" placeholder={t.evals.agentPlaceholder} value={draft?.agent ?? ''} onChange={(e) => setDraft((d) => d && { ...d, agent: e.target.value })} />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>{t.common.cancel}</Button>
            <Button type="button" data-testid="create-eval-btn" disabled={!draft?.name || !draft.agent} onClick={() => void create()}>
              {t.files.create}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
