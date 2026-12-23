import { useEffect, useState } from 'react';
import type { AppSettings } from '@shared/types';
import { BUILTIN_PROFILES, DEFAULT_RESOURCES, isResourceSpec } from '@shared/resources';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { useApi } from '../../api/ApiContext';

const CUSTOM = '__custom';

export function useResourceSettings() {
  const api = useApi();
  const [settings, setSettings] = useState<Pick<AppSettings, 'defaultResources' | 'resourceProfiles'>>({
    defaultResources: 'balanced',
    resourceProfiles: [],
  });
  useEffect(() => {
    let alive = true;
    void api?.app
      ?.getSettings()
      .then((s) => alive && setSettings({ defaultResources: s.defaultResources ?? 'balanced', resourceProfiles: s.resourceProfiles ?? [] }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [api]);
  return settings;
}

export function builtinLabel(id: (typeof BUILTIN_PROFILES)[number]['id'], t: ReturnType<typeof useI18n>['t']): string {
  return t.resources[id];
}

/** What a spec is called: a built-in or saved profile name, else the spec itself. */
export function specName(
  spec: string,
  profiles: AppSettings['resourceProfiles'],
  t: ReturnType<typeof useI18n>['t'],
): string {
  const user = profiles.find((p) => p.spec === spec);
  if (user) return user.name;
  const built = BUILTIN_PROFILES.find((b) => b.spec === spec);
  return built ? builtinLabel(built.id, t) : spec;
}

/** A project's resource limit: follow the default profile, pick another profile, or set CPU and memory by hand. */
export function ResourcePicker({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (preset: string) => void;
}) {
  const { t } = useI18n();
  const { defaultResources, resourceProfiles } = useResourceSettings();
  const known = [
    ...BUILTIN_PROFILES.map((b) => ({ key: `b:${b.id}`, spec: b.spec, label: builtinLabel(b.id, t) })),
    ...resourceProfiles.map((p) => ({ key: `u:${p.name}`, spec: p.spec, label: p.name })),
  ];
  const matched = known.find((k) => k.spec === value);
  const isDefault = value === DEFAULT_RESOURCES;
  const selected = isDefault ? DEFAULT_RESOURCES : matched ? matched.spec : CUSTOM;

  const [custom, setCustom] = useState(false);
  const [cpu, setCpu] = useState('');
  const [memory, setMemory] = useState('');
  const showCustom = custom || (selected === CUSTOM && !isDefault);
  const draft = [cpu && `cpu=${cpu}`, memory && `memory=${memory}`].filter(Boolean).join(',');
  const valid = draft !== '' && isResourceSpec(draft);

  const beginCustom = () => {
    const m = /cpu=([\d.]+)/.exec(isDefault ? defaultResources : value);
    const mem = /memory=(\w+)/.exec(isDefault ? defaultResources : value);
    setCpu(m?.[1] ?? '2');
    setMemory(mem?.[1] ?? '4Gi');
    setCustom(true);
  };

  return (
    <div className="space-y-1.5">
      <select
        id={id}
        data-testid="resource-select"
        value={showCustom ? CUSTOM : selected}
        onChange={(e) => {
          if (e.target.value === CUSTOM) {
            beginCustom();
            return;
          }
          setCustom(false);
          onChange(e.target.value);
        }}
        className="h-8 w-full rounded-lg border border-border bg-background px-2 text-[11px] text-foreground"
      >
        <option value={DEFAULT_RESOURCES}>
          {t.resources.useDefault} ({specName(defaultResources, resourceProfiles, t)})
        </option>
        {known.map((k) => (
          <option key={k.key} value={k.spec}>
            {k.label}
            {k.spec !== 'balanced' && k.spec !== 'off' ? ` · ${k.spec}` : ''}
          </option>
        ))}
        <option value={CUSTOM}>
          {t.resources.custom}
          {selected === CUSTOM && !isDefault ? ` · ${value}` : ''}
        </option>
      </select>
      {showCustom && (
        <div className="flex items-end gap-1.5" dir="ltr" data-testid="resource-custom">
          <label className="min-w-0 flex-1 text-[10px] text-muted-foreground">
            CPU
            <Input
              data-testid="resource-cpu"
              inputMode="decimal"
              value={cpu}
              onChange={(e) => setCpu(e.target.value.trim())}
              placeholder="2"
              className="h-7 text-xs"
            />
          </label>
          <label className="min-w-0 flex-1 text-[10px] text-muted-foreground">
            {t.resources.memory}
            <Input
              data-testid="resource-memory"
              value={memory}
              onChange={(e) => setMemory(e.target.value.trim())}
              placeholder="4Gi"
              className="h-7 text-xs"
            />
          </label>
          <Button
            type="button"
            size="sm"
            data-testid="resource-apply"
            disabled={!valid}
            className="h-7 text-xs"
            onClick={() => {
              onChange(draft);
              setCustom(false);
            }}
          >
            {t.resources.apply}
          </Button>
        </div>
      )}
      {showCustom && !valid && draft !== '' && (
        <p role="alert" className="text-[11px] text-destructive">{t.resources.invalid}</p>
      )}
    </div>
  );
}
