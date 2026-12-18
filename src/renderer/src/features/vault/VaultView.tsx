import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { SecretEntry, WorkspaceRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import { useApi } from '../../api/ApiContext';

type Scope = 'workspace' | 'account';
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

export function VaultView({ workspace }: { workspace: WorkspaceRecord | null }) {
  const api = useApi();
  const { t } = useI18n();
  const [scope, setScope] = useState<Scope>(workspace ? 'workspace' : 'account');
  const [secrets, setSecrets] = useState<SecretEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const wsName = scope === 'workspace' ? (workspace?.name ?? null) : null;

  const refresh = useCallback(async () => {
    if (!api) return;
    setLoading(true);
    try {
      setSecrets(await api.vault.list(wsName));
      setError(null);
    } catch (e) {
      setSecrets([]);
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }, [wsName, api]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const closeAdd = () => {
    // The value never outlives the dialog.
    setAdding(false);
    setName('');
    setValue('');
  };

  const save = async () => {
    if (!api) return;
    setSaving(true);
    try {
      await api.vault.set({ workspaceName: wsName, name, value });
      closeAdd();
      setError(null);
      await refresh();
    } catch (e) {
      setValue('');
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!api || !removing) return;
    const target = removing;
    setRemoving(null);
    try {
      await api.vault.delete({ workspaceName: wsName, name: target });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  };

  return (
    <div className="space-y-3 text-start" data-testid="vault-view">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-border p-0.5">
          {(['workspace', 'account'] as const).map((s) => (
            <button
              key={s}
              type="button"
              data-testid={`vault-scope-${s}`}
              disabled={s === 'workspace' && !workspace}
              onClick={() => setScope(s)}
              className={cn('rounded-md px-3 py-1 text-xs cursor-pointer disabled:opacity-40', scope === s ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
            >
              {s === 'workspace' ? t.vault.project : t.vault.account}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-muted-foreground">{scope === 'workspace' ? t.vault.projectHint : t.vault.accountHint}</span>
        <div className="ms-auto flex gap-1.5">
          <Button type="button" size="icon" variant="ghost" aria-label={t.common.refresh} onClick={() => void refresh()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
          <Button type="button" size="sm" data-testid="vault-add-btn" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span>{t.vault.add}</span>
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">{error}</p>
      )}

      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {secrets.length === 0 && !loading && <li className="p-3 text-xs text-muted-foreground">{t.vault.none}</li>}
        {secrets.map((s) => (
          <li key={s.name} className="flex items-center gap-2 px-3 py-2" data-testid={`secret-${s.name}`}>
            <KeyRound className="h-4 w-4 shrink-0 text-primary" />
            <bdi dir="ltr" className="text-xs font-medium">{s.name}</bdi>
            <span className="text-xs text-muted-foreground">••••••••</span>
            {s.scope && <Badge variant="outline">{s.scope === 'account' ? t.vault.account : t.vault.project}</Badge>}
            {s.sites.map((site) => (
              <Badge key={site} variant="secondary"><bdi dir="ltr">{site}</bdi></Badge>
            ))}
            <Button type="button" size="icon" variant="ghost" className="ms-auto" aria-label={t.vault.remove} data-testid={`secret-remove-${s.name}`} onClick={() => setRemoving(s.name)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-muted-foreground">{t.vault.neverShown}</p>

      <Dialog open={adding} onOpenChange={(o) => !o && closeAdd()}>
        <DialogContent title={t.vault.add}>
          <p className="mb-2 text-xs text-muted-foreground text-start">{t.vault.addHint}</p>
          <div className="space-y-2">
            <Input dir="ltr" data-testid="vault-name" placeholder="STRIPE_KEY" value={name} onChange={(e) => setName(e.target.value.trim())} autoComplete="off" />
            <Input dir="ltr" type="password" data-testid="vault-value" placeholder={t.vault.valuePlaceholder} value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={closeAdd}>{t.common.cancel}</Button>
            <Button type="button" data-testid="vault-save-btn" disabled={!NAME_RE.test(name) || !value || saving} onClick={() => void save()}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{t.common.save}</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent title={t.vault.removeTitle}>
          <p className="mb-4 text-sm text-muted-foreground text-start">
            <bdi dir="ltr">{removing}</bdi> — {t.vault.removeBody}
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRemoving(null)}>{t.common.cancel}</Button>
            <Button type="button" variant="destructive" data-testid="vault-remove-confirm" onClick={() => void remove()}>{t.vault.remove}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
