import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ResourceProfile } from '@shared/types';
import { BUILTIN_PROFILES, isResourceSpec, isValidProfileName } from '@shared/resources';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { builtinLabel } from './ResourcePicker';
import { useApi } from '../../api/ApiContext';

/** Settings → Projects: the default resource profile, and the user's own profiles beside the built-in ones. */
export function ResourceProfilesPanel() {
  const api = useApi();
  const { t } = useI18n();
  const [defaultResources, setDefault] = useState('balanced');
  const [profiles, setProfiles] = useState<ResourceProfile[]>([]);
  const [name, setName] = useState('');
  const [cpu, setCpu] = useState('');
  const [memory, setMemory] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api?.app
      ?.getSettings()
      .then((s) => {
        setDefault(s.defaultResources ?? 'balanced');
        setProfiles(s.resourceProfiles ?? []);
      })
      .catch(() => undefined);
  }, [api]);

  const save = async (nextDefault: string, nextProfiles: ResourceProfile[]) => {
    setError(null);
    try {
      const s = await api!.app.setResources({ defaultResources: nextDefault, profiles: nextProfiles });
      setDefault(s.defaultResources);
      setProfiles(s.resourceProfiles);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      return false;
    }
  };

  const spec = [cpu && `cpu=${cpu}`, memory && `memory=${memory}`].filter(Boolean).join(',');
  const canAdd =
    isValidProfileName(name.trim()) &&
    isResourceSpec(spec) &&
    !profiles.some((p) => p.name.toLowerCase() === name.trim().toLowerCase());

  const options = [
    ...BUILTIN_PROFILES.map((b) => ({ key: b.id, spec: b.spec, label: builtinLabel(b.id, t) })),
    ...profiles.map((p) => ({ key: `u:${p.name}`, spec: p.spec, label: p.name })),
  ];

  return (
    <section data-testid="resource-profiles" className="rounded-xl border border-border bg-card p-4 text-start">
      <h3 className="text-sm font-semibold">{t.resources.title}</h3>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{t.resources.hint}</p>

      <label className="mt-3 block text-[11px] font-medium text-muted-foreground" htmlFor="default-resources">
        {t.resources.defaultProfile}
      </label>
      <select
        id="default-resources"
        data-testid="default-resources-select"
        value={options.some((o) => o.spec === defaultResources) ? defaultResources : 'balanced'}
        onChange={(e) => void save(e.target.value, profiles)}
        className="mt-1 h-8 w-full rounded-lg border border-border bg-background px-2 text-xs"
      >
        {options.map((o) => (
          <option key={o.key} value={o.spec}>
            {o.label}
            {o.spec !== 'balanced' && o.spec !== 'off' ? ` · ${o.spec}` : ''}
          </option>
        ))}
      </select>

      <div className="mt-4 text-[11px] font-medium text-muted-foreground">{t.resources.myProfiles}</div>
      <ul className="mt-1 space-y-1">
        {profiles.length === 0 && <li className="text-[11px] text-muted-foreground">{t.resources.noProfiles}</li>}
        {profiles.map((p) => (
          <li key={p.name} data-testid={`profile-${p.name}`} className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs">
            <span dir="auto" className="min-w-0 truncate font-medium">{p.name}</span>
            <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">{p.spec}</span>
            <button
              type="button"
              aria-label={t.common.delete}
              data-testid={`profile-delete-${p.name}`}
              onClick={() => {
                // A default that pointed at this profile falls back to balanced.
                const next = profiles.filter((x) => x.name !== p.name);
                const stillThere = [...BUILTIN_PROFILES, ...next].some((o) => o.spec === defaultResources);
                void save(stillThere ? defaultResources : 'balanced', next);
              }}
              className="cursor-pointer text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-end gap-1.5">
        <label className="min-w-32 flex-1 text-[10px] text-muted-foreground">
          {t.resources.profileName}
          <Input data-testid="profile-name" dir="auto" value={name} onChange={(e) => setName(e.target.value)} className="h-8 text-xs" />
        </label>
        <label className="w-20 text-[10px] text-muted-foreground">
          CPU
          <Input data-testid="profile-cpu" dir="ltr" inputMode="decimal" value={cpu} onChange={(e) => setCpu(e.target.value.trim())} placeholder="2" className="h-8 text-xs" />
        </label>
        <label className="w-24 text-[10px] text-muted-foreground">
          {t.resources.memory}
          <Input data-testid="profile-memory" dir="ltr" value={memory} onChange={(e) => setMemory(e.target.value.trim())} placeholder="4Gi" className="h-8 text-xs" />
        </label>
        <Button
          type="button"
          size="sm"
          data-testid="profile-add"
          disabled={!canAdd}
          onClick={async () => {
            if (await save(defaultResources, [...profiles, { name: name.trim(), spec }])) {
              setName('');
              setCpu('');
              setMemory('');
            }
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t.resources.add}</span>
        </Button>
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground">{t.resources.specHint}</p>
      {error && <p role="alert" className="mt-1 text-[11px] text-destructive">{error}</p>}
    </section>
  );
}
