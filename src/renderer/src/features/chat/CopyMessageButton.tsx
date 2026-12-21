import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Button } from '@renderer/components/ui/button';
import { cn } from '@renderer/lib/utils';

/** Copies one chat message's text (a past prompt, or koder's answer) and says so for a moment. */
export function CopyMessageButton({
  id,
  text,
  className,
}: {
  id: string;
  text: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const handleCopy = () => {
    const writing = navigator.clipboard?.writeText(text);
    if (!writing) return;
    void writing
      .then(() => {
        setCopied(true);
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => undefined);
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-testid={`copy-msg-${id}`}
      aria-label={copied ? t.common.copied : t.common.copy}
      title={copied ? t.common.copied : t.common.copy}
      onClick={handleCopy}
      className={cn('h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground', className)}
    >
      {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
      <span>{copied ? t.common.copied : t.common.copy}</span>
    </Button>
  );
}
