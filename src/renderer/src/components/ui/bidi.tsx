import * as React from 'react';
import { cn } from '@renderer/lib/utils';

/**
 * Isolates inline technical tokens (paths, CLI flags, identifiers, URLs)
 * inside RTL prose using <bdi dir="ltr"> and unicode-bidi: isolate.
 */
export function BdiToken({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <bdi
      dir="ltr"
      className={cn(
        'bidi-isolate inline-block rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground',
        className,
      )}
    >
      {children}
    </bdi>
  );
}

/**
 * Strictly LTR container for code blocks, unified diffs, terminal outputs,
 * file trees, and cron expressions regardless of global app direction.
 */
export function LtrBlock({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div dir="ltr" className={cn('text-start font-mono text-xs leading-relaxed', className)}>
      {children}
    </div>
  );
}
