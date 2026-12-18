import { useI18n } from '@renderer/i18n/I18nContext';
import { contextLevel } from '@renderer/lib/comforts';
import { cn } from '@renderer/lib/utils';

export function ContextMeter({ tokens }: { tokens: number }) {
  const { t } = useI18n();
  const { pct, level } = contextLevel(tokens);
  return (
    <div className="flex items-center gap-2 px-1 text-[11px] text-muted-foreground" data-testid="context-meter" title={t.composer.contextHint}>
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t.composer.context}>
        <div
          className={cn('h-full rounded-full', level === 'ok' ? 'bg-primary' : level === 'high' ? 'bg-amber-500' : 'bg-red-500')}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span data-testid="context-pct">{t.composer.context} ~{pct}%</span>
    </div>
  );
}
