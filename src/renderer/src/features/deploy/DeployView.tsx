import { useState } from 'react';
import { Eye, History, ListChecks, Loader2, Rocket, Undo2 } from 'lucide-react';
import type { DeployAction, DeployResult, WorkspaceRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { LtrBlock } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import { useApi } from '../../api/ApiContext';

type Busy = 'status' | 'history' | 'preview' | 'deploy' | 'restore-preview' | 'restore' | null;

export function DeployView({ workspace }: { workspace: WorkspaceRecord | null }) {
  const api = useApi();
  const { t } = useI18n();
  const [target, setTarget] = useState(() => (workspace?.name ?? '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, ''));
  const [busy, setBusy] = useState<Busy>(null);
  const [result, setResult] = useState<(DeployResult & { title: string }) | null>(null);
  const [previewed, setPreviewed] = useState(false);
  const [deployOpen, setDeployOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [allowDelete, setAllowDelete] = useState(false);
  const [restorePath, setRestorePath] = useState('');
  const [restoreRev, setRestoreRev] = useState('');
  const [restorePreviewed, setRestorePreviewed] = useState(false);
  const [revisions, setRevisions] = useState<string[]>([]);

  if (!workspace) return <p className="text-sm text-muted-foreground text-start">{t.files.noProject}</p>;

  const act = async (action: DeployAction, title: string): Promise<DeployResult | null> => {
    if (!api) return null;
    setBusy(action.kind);
    try {
      const res = await api.deploy.run({ workspaceId: workspace.id, action });
      setResult({ ...res, title });
      return res;
    } catch (e) {
      setResult({ ok: false, output: e instanceof Error ? e.message : 'Failed', revisions: [], title });
      return null;
    } finally {
      setBusy(null);
    }
  };

  const validTarget = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(target);
  const spin = (k: Exclude<Busy, null>, icon: React.ReactNode) => (busy === k ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon);

  const closeDeploy = () => {
    setDeployOpen(false);
    setTyped('');
    setAllowDelete(false);
  };

  return (
    <div className="space-y-4 text-start" data-testid="deploy-view">
      <div className="rounded-xl border border-border bg-card p-4">
        <label className="mb-1 block text-xs font-medium">{t.deploy.target}</label>
        <Input dir="ltr" data-testid="deploy-target" value={target} onChange={(e) => { setTarget(e.target.value); setPreviewed(false); }} className="max-w-sm" />
        <p className="mt-1 text-[11px] text-muted-foreground">{t.deploy.targetHint}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" data-testid="deploy-status-btn" disabled={!validTarget || busy !== null} onClick={() => void act({ kind: 'status', target }, t.deploy.status)}>
            {spin('status', <ListChecks className="h-3.5 w-3.5" />)}<span>{t.deploy.status}</span>
          </Button>
          <Button type="button" size="sm" variant="outline" data-testid="deploy-preview-btn" disabled={!validTarget || busy !== null}
            onClick={async () => { const r = await act({ kind: 'preview', target }, t.deploy.preview); setPreviewed(Boolean(r?.ok)); }}>
            {spin('preview', <Eye className="h-3.5 w-3.5" />)}<span>{t.deploy.preview}</span>
          </Button>
          <Button type="button" size="sm" data-testid="deploy-open-btn" disabled={!validTarget || !previewed || busy !== null} onClick={() => setDeployOpen(true)}>
            {spin('deploy', <Rocket className="h-3.5 w-3.5" />)}<span>{t.deploy.deploy}</span>
          </Button>
          <Button type="button" size="sm" variant="outline" data-testid="deploy-history-btn" disabled={!validTarget || busy !== null}
            onClick={async () => { const r = await act({ kind: 'history', target }, t.deploy.history); setRevisions(r?.revisions ?? []); }}>
            {spin('history', <History className="h-3.5 w-3.5" />)}<span>{t.deploy.history}</span>
          </Button>
        </div>
        {!previewed && <p className="mt-2 text-[11px] text-muted-foreground">{t.deploy.previewFirst}</p>}
      </div>

      {result && (
        <div className="rounded-xl border border-border bg-card p-3" data-testid="deploy-result">
          <div className={cn('mb-1.5 text-xs font-semibold', result.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300')}>
            {result.title} · {result.ok ? t.deploy.ok : t.deploy.failed}
          </div>
          <LtrBlock className="max-h-72 overflow-auto whitespace-pre-wrap">{result.output || '—'}</LtrBlock>
          {revisions.length > 0 && result.title === t.deploy.history && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">{t.deploy.restoreFrom}</span>
              {revisions.slice(0, 12).map((r) => (
                <Button key={r} type="button" size="sm" variant="outline" data-testid={`restore-${r}`}
                  onClick={() => { setRestoreRev(r); setRestorePreviewed(false); setRestoreOpen(true); }}>
                  <Undo2 className="h-3 w-3" /><span dir="ltr">{r}</span>
                </Button>
              ))}
            </div>
          )}
        </div>
      )}

      <Dialog open={deployOpen} onOpenChange={(o) => !o && closeDeploy()}>
        <DialogContent title={t.deploy.confirmTitle}>
          <p className="mb-3 text-sm text-muted-foreground text-start">{t.deploy.confirmBody}</p>
          <label className="mb-1 block text-xs font-medium">{t.deploy.typeName} <bdi dir="ltr">{target}</bdi></label>
          <Input dir="ltr" data-testid="deploy-confirm-input" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <label className="mt-3 flex items-start gap-2 text-xs">
            <input type="checkbox" data-testid="deploy-allow-delete" checked={allowDelete} onChange={(e) => setAllowDelete(e.target.checked)} />
            <span>{t.deploy.allowDelete}</span>
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={closeDeploy}>{t.common.cancel}</Button>
            <Button type="button" data-testid="deploy-confirm-btn" disabled={typed !== target}
              onClick={async () => { closeDeploy(); await act({ kind: 'deploy', target, confirmName: typed, allowDelete }, t.deploy.deploy); setPreviewed(false); }}>
              {t.deploy.deploy}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={restoreOpen} onOpenChange={(o) => { if (!o) { setRestoreOpen(false); setTyped(''); } }}>
        <DialogContent title={t.deploy.restoreTitle}>
          <p className="mb-2 text-xs text-muted-foreground text-start">{t.deploy.restoreHint} <bdi dir="ltr">{restoreRev}</bdi></p>
          <Input dir="ltr" data-testid="restore-path" placeholder="agents/writer/agent.md" value={restorePath} onChange={(e) => { setRestorePath(e.target.value.trim()); setRestorePreviewed(false); }} />
          <Button type="button" size="sm" variant="outline" className="mt-2" data-testid="restore-preview-btn" disabled={!restorePath || busy !== null}
            onClick={async () => { const r = await act({ kind: 'restore-preview', target, path: restorePath, revision: restoreRev }, t.deploy.restoreTitle); setRestorePreviewed(Boolean(r?.ok)); }}>
            {spin('restore-preview', <Eye className="h-3.5 w-3.5" />)}<span>{t.deploy.preview}</span>
          </Button>
          {restorePreviewed && (
            <>
              <label className="mb-1 mt-3 block text-xs font-medium">{t.deploy.typeName} <bdi dir="ltr">{target}</bdi></label>
              <Input dir="ltr" data-testid="restore-confirm-input" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRestoreOpen(false)}>{t.common.cancel}</Button>
            <Button type="button" data-testid="restore-confirm-btn" disabled={!restorePreviewed || typed !== target}
              onClick={async () => { setRestoreOpen(false); await act({ kind: 'restore', target, path: restorePath, revision: restoreRev, confirmName: typed }, t.deploy.restoreTitle); setTyped(''); }}>
              {t.deploy.restore}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
