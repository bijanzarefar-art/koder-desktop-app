import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Download, Loader2, RefreshCw, Search } from 'lucide-react';
import type { GalleryEntry, GalleryInstallResult, WorkspaceRecord } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import { useApi } from '../../api/ApiContext';

type Filter = 'all' | 'skills' | 'tools' | 'scripts';

export function GalleryView({
  workspace,
  connected,
  onOpenAuth,
  onSkillsChanged,
}: {
  workspace: WorkspaceRecord | null;
  connected: boolean;
  onOpenAuth: () => void;
  onSkillsChanged: () => void;
}) {
  const api = useApi();
  const { t } = useI18n();
  const [items, setItems] = useState<GalleryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [busyName, setBusyName] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'reinstall' | 'upgrade'; item: GalleryEntry } | null>(null);

  const wsId = workspace?.id ?? null;

  const load = useCallback(async () => {
    if (!api || !connected) return;
    setLoading(true);
    try {
      setItems(await api.gallery.list(wsId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }, [connected, wsId, api]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (filter === 'all' || i.kind === filter) &&
        (!q || `${i.name} ${i.title} ${i.description}`.toLowerCase().includes(q)),
    );
  }, [items, filter, query]);

  const reasonText = (r: Extract<GalleryInstallResult, { ok: false }>['reason']): string =>
    ({
      exists: t.gallery.exists,
      invalid: t.gallery.invalid,
      empty: t.gallery.invalid,
      'too-large': t.gallery.invalid,
      'not-found': t.gallery.invalid,
      'no-project': t.gallery.noProject,
    })[r];

  const install = async (item: GalleryEntry, overwrite: boolean) => {
    if (!wsId || !api) return;
    setBusyName(item.name);
    setNotice(null);
    try {
      const res = await api.gallery.install({ workspaceId: wsId, name: item.name, overwrite });
      if (res.ok) {
        setNotice(t.gallery.installed.replace('{name}', item.name));
        onSkillsChanged();
        await load();
      } else {
        setError(reasonText(res.reason));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusyName(null);
    }
  };

  const upgrade = async (item: GalleryEntry) => {
    if (!api) return;
    setBusyName(item.name);
    setNotice(null);
    try {
      const res = await api.gallery.upgrade(item.name);
      if (res.ok) setNotice(res.output || t.gallery.upgraded);
      else setError(res.output);
      await load();
    } finally {
      setBusyName(null);
    }
  };

  if (!connected) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 text-start">
        <p className="mb-3 text-sm text-muted-foreground">{t.gallery.signInFirst}</p>
        <Button type="button" size="sm" onClick={onOpenAuth}>
          {t.common.signIn}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-start" data-testid="gallery-view">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="ps-8"
            data-testid="gallery-search"
            placeholder={t.gallery.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex gap-0.5 rounded-lg bg-muted p-0.5">
          {(['all', 'skills', 'tools', 'scripts'] as const).map((f) => (
            <button
              key={f}
              type="button"
              data-testid={`gallery-filter-${f}`}
              onClick={() => setFilter(f)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer',
                filter === f ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground',
              )}
            >
              {t.gallery[f]}
            </button>
          ))}
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label={t.common.refresh} onClick={() => void load()}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        </Button>
      </div>

      {!workspace && <p className="text-xs text-muted-foreground">{t.gallery.noProjectHint}</p>}
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2 text-xs" data-testid="gallery-notice">
          {notice}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map((item) => (
          <div key={`${item.kind}/${item.name}`} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3" data-testid={`gallery-${item.name}`}>
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold">{item.title}</span>
              <Badge variant="outline">{t.gallery[item.kind]}</Badge>
              {item.installedInProject && (
                <span className="ms-auto inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  {t.gallery.inProject}
                </span>
              )}
            </div>
            <BdiToken>{item.kind === 'skills' ? `/${item.name}` : item.name}</BdiToken>
            <p dir="auto" className="line-clamp-3 flex-1 text-xs text-muted-foreground">
              {item.description}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {item.installable && (
                <Button
                  type="button"
                  size="sm"
                  data-testid={`gallery-install-${item.name}`}
                  disabled={!workspace || busyName === item.name}
                  onClick={() => (item.installedInProject ? setConfirm({ kind: 'reinstall', item }) : void install(item, false))}
                >
                  {busyName === item.name ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  <span>{item.installedInProject ? t.gallery.reinstall : t.gallery.install}</span>
                </Button>
              )}
              {item.accountCopy && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid={`gallery-upgrade-${item.name}`}
                  disabled={busyName === item.name}
                  onClick={() => setConfirm({ kind: 'upgrade', item })}
                >
                  {t.gallery.upgrade}
                </Button>
              )}
              {item.accountCopy && <span className="text-[11px] text-muted-foreground">{t.gallery.accountCopy}: {item.accountCopy}</span>}
            </div>
          </div>
        ))}
      </div>
      {shown.length === 0 && !loading && <p className="text-xs text-muted-foreground">{t.gallery.none}</p>}

      <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent title={confirm?.kind === 'upgrade' ? t.gallery.upgradeTitle : t.gallery.reinstallTitle}>
          <p className="mb-4 text-sm text-muted-foreground text-start">
            {confirm?.kind === 'upgrade' ? t.gallery.upgradeBody : t.gallery.reinstallBody} <BdiToken>{confirm?.item.name ?? ''}</BdiToken>
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirm(null)}>{t.common.cancel}</Button>
            <Button
              type="button"
              data-testid="gallery-confirm-btn"
              onClick={() => {
                const c = confirm;
                setConfirm(null);
                if (!c) return;
                void (c.kind === 'upgrade' ? upgrade(c.item) : install(c.item, true));
              }}
            >
              {t.common.confirm}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
