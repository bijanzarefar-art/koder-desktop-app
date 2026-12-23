import { useCallback, useEffect, useState } from 'react';
import { Cloud, KeyRound, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import type { CloudModelInfo, ModelConfig, ModelProvider } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import { useApi } from '../../api/ApiContext';

const PROVIDERS: Array<{ id: ModelProvider; label: string; keyHint: string }> = [
  { id: 'anthropic', label: 'Anthropic (Claude)', keyHint: 'sk-ant-api…' },
  { id: 'openai', label: 'OpenAI (GPT)', keyHint: 'sk-…' },
];

export function ModelsPanel({ connected, onOpenAuth }: { connected: boolean; onOpenAuth: () => void }) {
  const api = useApi();
  const { t } = useI18n();
  const [config, setConfig] = useState<ModelConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [provider, setProvider] = useState<ModelProvider>('anthropic');
  const [keyDraft, setKeyDraft] = useState('');
  const [confirmFoldrun, setConfirmFoldrun] = useState<ModelProvider | null>(null);
  const [prices, setPrices] = useState<string | null>(null);
  /** undefined = not asked yet, null = the platform could not list models. */
  const [catalog, setCatalog] = useState<CloudModelInfo[] | null | undefined>(undefined);

  const load = useCallback(async () => {
    if (!api || !connected) return;
    setLoading(true);
    try {
      setConfig(await api.models.get());
    } finally {
      setLoading(false);
    }
    try {
      const list = typeof api.models.list === 'function' ? await api.models.list() : null;
      setCatalog(Array.isArray(list) ? list : null);
    } catch {
      setCatalog(null);
    }
  }, [connected, api]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<{ ok: boolean; output: string }>) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fn();
      setNotice({ ok: res.ok, text: res.output || (res.ok ? t.common.confirm : 'Failed') });
      if (res.ok) await load();
      return res.ok;
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Failed' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveKey = async (use: boolean) => {
    if (!api || keyDraft.trim().length < 8) return;
    const ok = await run(() =>
      api!.models.set({ kind: 'key', provider, key: keyDraft.trim(), use }),
    );
    if (ok) setKeyDraft(''); // the key never stays in the UI once it is handed over
  };

  if (!connected) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 text-start">
        <p className="mb-3 text-sm text-muted-foreground">{t.models.signInFirst}</p>
        <Button type="button" size="sm" onClick={onOpenAuth}>
          {t.common.signIn}
        </Button>
      </div>
    );
  }

  const byokOff = config?.byokEnabled === false;
  const current =
    config?.source === 'foldrun'
      ? `${t.models.sourceFoldrun} · ${config.supply ?? ''}`
      : config?.source === 'own'
        ? `${t.models.sourceOwn} · ${config.provider ?? ''}`
        : t.models.notChosen;

  return (
    <div className="space-y-5 text-start" data-testid="models-panel">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t.models.current}
          </div>
          <div className="mt-0.5 truncate text-sm font-medium" data-testid="models-current">
            {loading ? t.common.loading : current}
          </div>
          {config?.keyLast4 && (
            <div className="text-[11px] text-muted-foreground">
              {t.models.keySaved} <BdiToken>…{config.keyLast4}</BdiToken>
            </div>
          )}
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label={t.common.refresh} onClick={() => void load()}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        </Button>
      </div>

      {config && !config.ok && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">
          {config.error}
        </p>
      )}

      {catalog !== undefined && (
        <section className="space-y-2" data-testid="models-catalog">
          <h3 className="text-sm font-semibold">{t.models.availableTitle}</h3>
          <p className="text-xs text-muted-foreground">{t.models.availableHint}</p>
          {catalog && catalog.length > 0 ? (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
              {catalog.map((m) => (
                <li
                  key={m.id}
                  data-testid={`catalog-model-${m.id}`}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <span className="font-medium" dir="ltr">{m.displayName}</span>
                  <span className="truncate text-[11px] text-muted-foreground" dir="ltr">{m.id}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p data-testid="models-catalog-empty" className="text-xs text-muted-foreground">
              {t.models.availableEmpty}
            </p>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Cloud className="h-4 w-4 text-primary" />
          <span>{t.models.foldrunTitle}</span>
        </h3>
        <p className="text-xs text-muted-foreground">{t.models.foldrunHint}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {PROVIDERS.map((p) => {
            const active = config?.source === 'foldrun' && config.supply === p.id;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`use-foldrun-${p.id}`}
                disabled={busy}
                onClick={() => setConfirmFoldrun(p.id)}
                className={cn(
                  'flex items-center justify-between rounded-xl border p-3 text-start text-sm cursor-pointer disabled:opacity-60',
                  active ? 'border-primary bg-accent' : 'border-border bg-card hover:border-primary/40',
                )}
              >
                <span className="font-medium">{p.label}</span>
                {active && <Badge variant="success">{t.common.enabled}</Badge>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound className="h-4 w-4 text-primary" />
          <span>{t.models.ownTitle}</span>
        </h3>
        <p className="text-xs text-muted-foreground">{t.models.ownHint}</p>
        {byokOff && (
          <p
            data-testid="byok-off-note"
            className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-900 dark:text-amber-200"
          >
            {t.models.byokOff}
          </p>
        )}
        <div className="flex gap-0.5 rounded-lg bg-muted p-0.5">
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`own-provider-${p.id}`}
              onClick={() => setProvider(p.id)}
              className={cn(
                'flex-1 rounded-md px-2 py-1.5 text-xs font-medium cursor-pointer',
                provider === p.id ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <Input
          dir="ltr"
          type="password"
          autoComplete="off"
          spellCheck={false}
          data-testid="own-key-input"
          value={keyDraft}
          onChange={(e) => setKeyDraft(e.target.value)}
          placeholder={PROVIDERS.find((p) => p.id === provider)?.keyHint}
        />
        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
          <span>{t.models.keyStorage}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            data-testid="save-key-use-btn"
            disabled={busy || keyDraft.trim().length < 8 || byokOff}
            onClick={() => void saveKey(true)}
          >
            {t.models.saveAndUse}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || config?.source !== 'foldrun' || byokOff}
            onClick={() => void run(() => api!.models.set({ kind: 'own' }))}
          >
            {t.models.switchToOwn}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy || !config?.keyLast4}
            onClick={() => void run(() => api!.models.set({ kind: 'remove-key' }))}
          >
            {t.models.removeKey}
          </Button>
        </div>
      </section>

      {notice && (
        <LtrBlock
          className={cn(
            'whitespace-pre-wrap rounded-lg border p-2',
            notice.ok
              ? 'border-emerald-500/30 bg-emerald-500/10'
              : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
          )}
        >
          {notice.text}
        </LtrBlock>
      )}

      <section className="space-y-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            const res = await api?.models.prices();
            setPrices(res?.output ?? '');
          }}
        >
          {t.models.showPrices}
        </Button>
        {prices !== null && (
          <LtrBlock className="max-h-64 overflow-auto whitespace-pre rounded-lg border border-border bg-muted/50 p-2">
            {prices || '—'}
          </LtrBlock>
        )}
        <p className="text-[11px] text-muted-foreground">{t.models.perChatHint}</p>
      </section>

      <Dialog open={confirmFoldrun !== null} onOpenChange={(o) => !o && setConfirmFoldrun(null)}>
        <DialogContent title={t.models.confirmTitle}>
          <p className="mb-4 text-sm text-muted-foreground text-start">{t.models.confirmBody}</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmFoldrun(null)}>
              {t.common.cancel}
            </Button>
            <Button
              type="button"
              data-testid="confirm-use-foldrun-btn"
              onClick={() => {
                const p = confirmFoldrun;
                setConfirmFoldrun(null);
                if (p) void run(() => api!.models.set({ kind: 'foldrun', provider: p }));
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
