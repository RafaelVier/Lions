import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ListPlus, X } from 'lucide-react';
import { Link } from 'react-router';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  ReasonDialog,
  SelectField,
  TextAreaField,
} from '@/components/ui';
import { EquipmentPicker } from '@/features/equipment/EquipmentPicker';
import { OrderStatusBadge } from '@/features/shared/badges';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { formatDateTime } from '@/lib/format';
import { orderService } from '@/services/loan.service';
import type { LoanOrderResponse, OrderStatus } from '@/types/api';
import { ORDER_STATUS_LABEL } from '@/types/api';

function ApproveDialog({
  order,
  onClose,
  onApproved,
}: {
  order: LoanOrderResponse;
  onClose(): void;
  onApproved(loanId: number): void;
}) {
  const [equipmentId, setEquipmentId] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      orderService.approve(order.id ?? 0, {
        equipmentId: equipmentId ?? 0,
        loanDate: null,
        retroactiveJustification: null,
        deliveryNotes: notes.trim() || null,
        deliveryPhotoUrl: null,
      }),
    onSuccess: (decision) => {
      if (decision.loan) onApproved(decision.loan.id);
      else onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (equipmentId !== null) mutation.mutate();
  };
  return (
    <Modal
      open
      title={`Aprovar solicitação nº ${order.id}`}
      description={`${order.beneficiaryName ?? ''} — ${order.equipmentTypeDescription ?? ''}. A aprovação registra o empréstimo do item escolhido.`}
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <EquipmentPicker
          value={equipmentId}
          onChange={setEquipmentId}
          type={order.equipmentType}
          beneficiaryId={order.beneficiaryId}
          error={submitted && equipmentId === null ? 'Escolha o equipamento.' : undefined}
        />
        <TextAreaField
          label="Observações da entrega"
          value={notes}
          maxLength={2000}
          onChange={(e) => setNotes(e.target.value)}
        />
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Aprovar e registrar empréstimo
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function OrderCard({
  order,
  onApprove,
  onQueue,
  onReject,
  onCancel,
}: {
  order: LoanOrderResponse;
  onApprove(): void;
  onQueue(): void;
  onReject(): void;
  onCancel(): void;
}) {
  const undecided = order.status === 'PENDENTE_ANALISE' || order.status === 'EM_FILA_ESPERA';
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted-fg">
            Solicitação nº {order.id} · {formatDateTime(order.createdAt)}
            {order.assistedRegistration ? ' · cadastro assistido' : ''}
          </p>
          <p className="font-semibold text-ink">
            {order.beneficiaryId ? (
              <Link to={`/beneficiarios/${order.beneficiaryId}`} className="hover:underline">
                {order.beneficiaryName}
              </Link>
            ) : (
              order.beneficiaryName
            )}
          </p>
          <p className="text-sm text-muted-fg">
            {order.equipmentTypeDescription} · CPF {order.maskedCpf ?? '—'} · {order.phone ?? ''}
          </p>
          {!order.forSelf && order.requesterName && (
            <p className="text-sm text-muted-fg">
              Pedido feito por {order.requesterName}
              {order.requesterRelationship ? ` (${order.requesterRelationship})` : ''}
            </p>
          )}
        </div>
        <OrderStatusBadge status={order.status} />
      </div>
      {order.needReason && (
        <details className="rounded-lg bg-field px-3 py-2 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">
            Motivo da necessidade (dado de saúde)
          </summary>
          <p className="mt-1 text-ink">{order.needReason}</p>
        </details>
      )}
      {order.rejectionReason && (
        <p className="text-sm text-muted-fg">Motivo da decisão: {order.rejectionReason}</p>
      )}
      {undecided && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onApprove} iconLeft={<Check className="size-4" />}>
            Aprovar
          </Button>
          {order.status === 'PENDENTE_ANALISE' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={onQueue}
              iconLeft={<ListPlus className="size-4" />}
            >
              Enviar para a fila
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={onReject}
            iconLeft={<X className="size-4" />}
          >
            Rejeitar
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      )}
    </li>
  );
}

type Action = { kind: 'approve' | 'queue' | 'reject' | 'cancel'; order: LoanOrderResponse };

// Solicitações (formulário público ou cadastro assistido) aguardando análise da equipe.
export function OrdersPanel({ onLoanCreated }: { onLoanCreated(loanId: number): void }) {
  const [status, setStatus] = useState<OrderStatus | ''>('PENDENTE_ANALISE');
  const [action, setAction] = useState<Action | null>(null);
  const query = useQuery({
    queryKey: ['orders', { status }],
    queryFn: () => orderService.list(status ? { status } : {}),
  });
  const close = () => setAction(null);
  const queue = useRefreshingMutation({
    mutationFn: (id: number) => orderService.sendToWaitlist(id),
    onSuccess: close,
  });
  const reject = useRefreshingMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => orderService.reject(id, reason),
    onSuccess: close,
  });
  const cancel = useRefreshingMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => orderService.cancel(id, reason),
    onSuccess: close,
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-xs">
        <SelectField
          label="Situação"
          value={status}
          placeholder="Todas"
          onChange={(e) => setStatus(e.target.value as OrderStatus | '')}
          options={(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => ({
            value: s,
            label: ORDER_STATUS_LABEL[s],
          }))}
        />
      </div>
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && (
        <EmptyState
          title="Nenhuma solicitação"
          description="As solicitações feitas pelo formulário público aparecem aqui para análise."
        />
      )}
      {query.data && query.data.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {query.data.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onApprove={() => setAction({ kind: 'approve', order })}
              onQueue={() => setAction({ kind: 'queue', order })}
              onReject={() => setAction({ kind: 'reject', order })}
              onCancel={() => setAction({ kind: 'cancel', order })}
            />
          ))}
        </ul>
      )}

      {action?.kind === 'approve' && (
        <ApproveDialog
          order={action.order}
          onClose={close}
          onApproved={(loanId) => {
            close();
            onLoanCreated(loanId);
          }}
        />
      )}
      <ConfirmDialog
        open={action?.kind === 'queue'}
        title="Enviar para a fila de espera"
        message={`${action?.order.beneficiaryName ?? ''} entra na fila de ${action?.order.equipmentTypeDescription ?? ''} pela data do pedido. Quando um item ficar disponível ele é reservado automaticamente.`}
        confirmLabel="Enviar para a fila"
        loading={queue.isPending}
        error={queue.isError ? errorMessage(queue.error) : null}
        onConfirm={() => action && queue.mutate(action.order.id ?? 0)}
        onClose={close}
      />
      <ReasonDialog
        open={action?.kind === 'reject'}
        title="Rejeitar solicitação"
        confirmLabel="Rejeitar"
        tone="danger"
        loading={reject.isPending}
        error={reject.isError ? errorMessage(reject.error) : null}
        onConfirm={(reason) => action && reject.mutate({ id: action.order.id ?? 0, reason })}
        onClose={close}
      />
      <ReasonDialog
        open={action?.kind === 'cancel'}
        title="Cancelar solicitação"
        confirmLabel="Cancelar solicitação"
        tone="danger"
        loading={cancel.isPending}
        error={cancel.isError ? errorMessage(cancel.error) : null}
        onConfirm={(reason) => action && cancel.mutate({ id: action.order.id ?? 0, reason })}
        onClose={close}
      />
    </div>
  );
}
