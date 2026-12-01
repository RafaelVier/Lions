import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type StatTone = 'primary' | 'success' | 'warning' | 'danger' | 'info';

const ICON_TONE: Record<StatTone, string> = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/15 text-success-fg',
  warning: 'bg-warning/15 text-warning-fg',
  danger: 'bg-danger/15 text-danger',
  info: 'bg-info/15 text-info',
};

// Número de destaque (indicador do painel). O valor fica em texto, nunca só em cor.
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'primary',
  children,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: StatTone;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-fg">{label}</p>
        {icon && (
          <span
            aria-hidden="true"
            className={cn('flex size-9 items-center justify-center rounded-xl', ICON_TONE[tone])}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="text-3xl font-bold tabular-nums text-ink">{value}</p>
      {hint && <p className="text-xs text-muted-fg">{hint}</p>}
      {children}
    </section>
  );
}
