import { useCallback, useEffect, useState } from 'react';
import { Bot, CheckCircle2, Loader2, Plus, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import type { AgentFileSummary, WorkspaceRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input, Textarea } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';

export function AgentsView({ workspace }: { workspace: WorkspaceRecord | null }) {
  const { t } = useI18n();
  const [agents, setAgents] = useState<AgentFileSummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [original, setOriginal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<{ ok: boolean; output: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [newName, setNewName] = useState<string | null>(null);

  const wsId = workspace?.id ?? null;
  const dirty = selected !== null && content !== original;

  const refresh = useCallback(async () => {
    if (!wsId || !window.koderApi) return;
    try {
      setAgents(await window.koderApi.agents.list(wsId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  }, [wsId]);

  useEffect(() => {
    setSelected(null);
    setContent('');
    setOriginal('');
    setCheck(null);
    void refresh();
  }, [refresh]);

  const open = async (path: string) => {
    if (!wsId || !window.koderApi) return;
    if (dirty && !window.confirm(t.agents.discard)) return;
    try {
      const text = await window.koderApi.agents.read({ workspaceId: wsId, path });
      setSelected(path);
      setContent(text);
      setOriginal(text);
      setCheck(null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  };

  const runCheck = async () => {
    if (!workspace || !window.koderApi) return;
    setChecking(true);
    try {
      setCheck(await window.koderApi.workspaces.runCheck(workspace.localPath));
    } catch (e) {
      setCheck({ ok: false, output: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setChecking(false);
    }
  };

  const save = async () => {
    if (!wsId || !selected || !window.koderApi) return;
    setBusy(true);
    try {
      await window.koderApi.agents.write({ workspaceId: wsId, path: selected, content });
      setOriginal(content);
      setError(null);
      await refresh();
      await runCheck(); // every save is validated at once
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (!wsId || !newName || !window.koderApi) return;
    try {
      const base = selected?.startsWith('workspaces/') ? selected.split('/').slice(0, 2).join('/') : '';
      const res = await window.koderApi.agents.create({ workspaceId: wsId, base, name: newName });
      setNewName(null);
      await refresh();
      await open(res.path);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  };

  if (!workspace) return <p className="text-sm text-muted-foreground text-start">{t.files.noProject}</p>;

  return (
    <div className="space-y-3 text-start" data-testid="agents-view">
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="flex min-h-[26rem] gap-3">
        <div className="flex w-64 shrink-0 flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span className="text-xs font-semibold">{t.agents.list}</span>
            <div className="flex gap-0.5">
              <Button type="button" size="icon" variant="ghost" aria-label={t.agents.newAgent} data-testid="new-agent-btn" onClick={() => setNewName('')}>
                <Plus className="h-4 w-4" />
              </Button>
              <Button type="button" size="icon" variant="ghost" aria-label={t.common.refresh} onClick={() => void refresh()}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
            {agents.length === 0 && <p className="p-2 text-xs text-muted-foreground">{t.agents.none}</p>}
            {agents.map((a) => (
              <button
                key={a.path}
                type="button"
                data-testid={`agent-${a.folder}`}
                onClick={() => void open(a.path)}
                className={cn(
                  'flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-start cursor-pointer',
                  selected === a.path ? 'bg-accent' : 'hover:bg-muted',
                )}
              >
                <span className="flex items-center gap-1.5 text-xs font-medium">
                  <Bot className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate" dir="ltr">{a.name}</span>
                  {a.model && <Badge variant="outline" className="ms-auto">{a.model}</Badge>}
                </span>
                <span dir="auto" className="line-clamp-2 text-[11px] text-muted-foreground">{a.description || '—'}</span>
                {(!a.hasFrontmatter || !a.nameMatchesFolder) && (
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">{t.agents.needsFix}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-border bg-card">
          {selected === null ? (
            <div className="m-auto text-xs text-muted-foreground">{t.agents.pick}</div>
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <BdiToken>{selected}</BdiToken>
                {dirty && <span className="text-[11px] text-amber-700 dark:text-amber-300">{t.files.unsaved}</span>}
                <div className="ms-auto flex gap-1.5">
                  <Button type="button" size="sm" variant="outline" data-testid="agent-check-btn" disabled={checking} onClick={() => void runCheck()}>
                    {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                    <span>{t.agents.validate}</span>
                  </Button>
                  <Button type="button" size="sm" data-testid="agent-save-btn" disabled={!dirty || busy} onClick={() => void save()}>
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{t.common.save}</span>
                  </Button>
                </div>
              </div>
              <Textarea
                dir="auto"
                data-testid="agent-editor"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                spellCheck={false}
                className="min-h-0 flex-1 resize-none rounded-none border-0 font-mono text-xs focus-visible:ring-0"
              />
              {check && (
                <div className="border-t border-border p-2" data-testid="agent-check-result">
                  <div className={cn('mb-1 flex items-center gap-1.5 text-xs font-medium', check.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300')}>
                    {check.ok ? <CheckCircle2 className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                    {check.ok ? t.agents.checkOk : t.agents.checkFailed}
                  </div>
                  <LtrBlock className="max-h-40 overflow-auto whitespace-pre-wrap">{check.output}</LtrBlock>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Dialog open={newName !== null} onOpenChange={(o) => !o && setNewName(null)}>
        <DialogContent title={t.agents.newAgent}>
          <p className="mb-2 text-xs text-muted-foreground text-start">{t.agents.newHint}</p>
          <Input dir="ltr" data-testid="new-agent-input" value={newName ?? ''} onChange={(e) => setNewName(e.target.value.toLowerCase())} placeholder="competitor-watcher" />
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNewName(null)}>{t.common.cancel}</Button>
            <Button type="button" data-testid="create-agent-btn" disabled={!newName} onClick={() => void create()}>
              {t.files.create}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
