import { useRef, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';

export type TabItem<T extends string> = { value: T; label: string; count?: number };

// O tipo das abas vem de `value` (o estado de quem usa); NoInfer impede que os itens o alarguem.
export type TabsProps<T extends string> = {
  label: string;
  items: TabItem<NoInfer<T>>[];
  value: T;
  onChange(value: NoInfer<T>): void;
};

// Abas simples (o conteúdo fica com quem usa). Setas esquerda/direita trocam de aba.
export function Tabs<T extends string>({ label, items, value, onChange }: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = (index + step + items.length) % items.length;
    onChange(items[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-field p-1"
    >
      {items.map((item, index) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold transition',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              selected ? 'bg-surface text-primary shadow-sm' : 'text-muted-fg hover:text-ink',
            )}
          >
            {item.label}
            {item.count !== undefined && (
              <span className="rounded-full bg-primary/10 px-1.5 text-[11px] text-primary">
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
