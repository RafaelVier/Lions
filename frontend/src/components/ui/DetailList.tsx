import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type DetailItem = { label: string; value: ReactNode; wide?: boolean };

// Pares rótulo/valor (dados de um cadastro). Valor vazio aparece como "—".
export function DetailList({ items, columns = 2 }: { items: DetailItem[]; columns?: 1 | 2 | 3 }) {
  return (
    <dl
      className={cn(
        'grid gap-x-6 gap-y-3',
        columns === 1 && 'grid-cols-1',
        columns === 2 && 'grid-cols-1 sm:grid-cols-2',
        columns === 3 && 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
      )}
    >
      {items.map((item) => (
        <div key={item.label} className={cn('min-w-0', item.wide && 'sm:col-span-full')}>
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            {item.label}
          </dt>
          <dd className="mt-0.5 break-words text-sm text-ink">
            {item.value === null || item.value === undefined || item.value === ''
              ? '—'
              : item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
