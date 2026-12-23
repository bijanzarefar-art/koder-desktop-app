import { useCallback, useEffect, useState } from 'react';
import { Brain, Check, ChevronDown } from 'lucide-react';
import type { CoderSettings } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Popover } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import { useApi } from '../../api/ApiContext';

export interface ModelChoice {
  id: string;
  label: string;
}

/** The fixed choices, shown until the platform's GET /v1/models list arrives (or when it cannot be read). */
export const MODEL_CHOICES: readonly ModelChoice[] = [
  { id: 'sonnet', label: 'Sonnet' },
  { id: 'opus', label: 'Opus' },
  { id: 'fable', label: 'Fable' },
  { id: 'haiku', label: 'Haiku' },
];
export const EFFORT_CHOICES = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

export function modelLabel(model: string | undefined, choices: readonly ModelChoice[] = MODEL_CHOICES): string {
  if (!model) return 'Default';
  return (
    choices.find((m) => m.id === model)?.label ??
    MODEL_CHOICES.find((m) => m.id === model)?.label ??
    model
  );
}

/** Model and effort of this project, shown in the composer. They live in the project's coder agent file. */
export function ModelPicker({ workspaceId }: { workspaceId: string | null }) {
  const api = useApi();
  const { t } = useI18n();
  const [settings, setSettings] = useState<CoderSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choices, setChoices] = useState<readonly ModelChoice[]>(MODEL_CHOICES);

  const load = useCallback(async () => {
    if (!workspaceId || !api?.coder) {
      setSettings(null);
      return;
    }
    try {
      setSettings(await api.coder.get(workspaceId));
    } catch {
      setSettings(null);
    }
  }, [workspaceId, api]);

  // The platform's own list (GET /v1/models). A failure keeps the fixed choices above.
  const loadModels = useCallback(async () => {
    const listModels = api?.models?.list;
    if (typeof listModels !== 'function') return;
    try {
      const models = await listModels();
      if (Array.isArray(models) && models.length > 0) {
        setChoices(models.map((m) => ({ id: m.id, label: m.displayName || m.id })));
      }
    } catch {
      // Not signed in, offline or an older platform: the fixed choices stay.
    }
  }, [api]);

  useEffect(() => {
    setError(null);
    void load();
    void loadModels();
  }, [load, loadModels]);

  if (!workspaceId) return null;

  const change = async (key: 'model' | 'effort', value: string | null) => {
    if (!api?.coder) return;
    setError(null);
    try {
      setSettings(await api.coder.set({ workspaceId, key, value }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  };

  const exists = settings?.exists === true;
  const item = (active: boolean, label: string, onClick: () => void, testId: string) => (
    <button
      key={testId}
      type="button"
      data-testid={testId}
      disabled={!exists}
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start text-xs',
        exists ? 'hover:bg-accent cursor-pointer' : 'opacity-50',
      )}
    >
      <span dir="ltr">{label}</span>
      {active && <Check className="h-3.5 w-3.5 text-primary" />}
    </button>
  );

  return (
    <Popover
      align="end"
      className="w-56"
      panelTestId="model-picker-panel"
      trigger={({ toggle }) => (
        <button
          type="button"
          data-testid="model-picker-btn"
          aria-label={t.composer.modelPicker}
          title={t.composer.modelPicker}
          onClick={() => {
            void load();
            void loadModels();
            toggle();
          }}
          className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
        >
          <span dir="ltr" className="font-medium">{modelLabel(settings?.model, choices)}</span>
          {settings?.effort && <span dir="ltr" className="text-[10px] opacity-70">· {settings.effort}</span>}
          <ChevronDown className="h-3 w-3" />
        </button>
      )}
    >
      <div className="p-1 text-start">
        {!exists && <p data-testid="model-picker-hint" className="px-2 py-1.5 text-[11px] text-muted-foreground">{t.composer.modelAfterFirst}</p>}
        <div className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t.composer.modelLabel}</div>
        {choices.map((m) => item(settings?.model === m.id, m.label, () => void change('model', m.id), `model-${m.id}`))}
        {settings?.model && !choices.some((m) => m.id === settings.model) &&
          item(true, settings.model, () => undefined, 'model-custom')}
        <div className="mt-1 flex items-center gap-1 border-t border-border px-2 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <Brain className="h-3 w-3" />
          <span>{t.composer.effortLabel}</span>
        </div>
        {item(!settings?.effort, t.composer.effortDefault, () => void change('effort', null), 'effort-default')}
        {EFFORT_CHOICES.map((e) => item(settings?.effort === e, e, () => void change('effort', e), `effort-${e}`))}
        {error && <p role="alert" className="px-2 py-1.5 text-[11px] text-destructive">{error}</p>}
        <p className="px-2 pb-1 pt-2 text-[10px] text-muted-foreground">{t.composer.modelNote}</p>
      </div>
    </Popover>
  );
}
