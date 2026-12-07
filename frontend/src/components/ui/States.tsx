import type { ReactNode } from 'react';
import { Inbox, RotateCw } from 'lucide-react';
import { errorMessage } from '@/api/errors';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';

export function LoadingState({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-fg">
      <Spinner label={label} />
      <span aria-hidden="true">{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Alert tone="danger" title="Não foi possível carregar">
      <p>{errorMessage(error)}</p>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          className="mt-2"
          onClick={onRetry}
          iconLeft={<RotateCw aria-hidden="true" className="size-3.5" />}
        >
          Tentar de novo
        </Button>
      )}
    </Alert>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-10 text-center">
      <span aria-hidden="true" className="text-muted">
        {icon ?? <Inbox className="size-8" />}
      </span>
      <p className="font-semibold text-ink">{title}</p>
      {description && <p className="max-w-md text-sm text-muted-fg">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
