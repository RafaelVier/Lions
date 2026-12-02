import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'success' | 'info' | 'warning' | 'danger' | 'muted' | 'primary';

const TONE_CLASS: Record<BadgeTone, string> = {
  success: 'bg-success/15 text-success-fg',
  info: 'bg-info/15 text-info',
  warning: 'bg-warning/15 text-warning-fg',
  danger: 'bg-danger/15 text-danger',
  muted: 'bg-muted/15 text-muted-fg',
  primary: 'bg-primary/10 text-primary',
};

// Selo com texto: a cor nunca é a única informação (o rótulo sempre aparece).
export function Badge({
  tone,
  children,
  dot = true,
  className,
}: {
  tone: BadgeTone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
        TONE_CLASS[tone],
        className,
      )}
    >
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
