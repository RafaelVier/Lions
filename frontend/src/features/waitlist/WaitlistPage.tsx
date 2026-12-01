import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
  ReasonDialog,
  SelectField,
  TextAreaField,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { NewLoanDialog } from '@/features/loans/NewLoanDialog';
import { WaitlistStatusBadge } from '@/features/shared/badges';
import { AllocationAssistant } from '@/features/waitlist/AllocationAssistant';
import { EnqueueDialog } from '@/features/waitlist/EnqueueDialog';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { formatDate, formatDateTime } from '@/lib/format';
import { waitlistService } from '@/services/waitlist.service';
import type {
  EquipmentType,
  PriorityReason,
  WaitlistEntryResponse,
  WaitlistStatus,
} from '@/types/api';
import { EQUIPMENT_TYPES, EQUIPMENT_TYPE_LABEL, PRIORITY_REASON_LABEL } from '@/types/api';

type StatusFilter = 'ativas' | WaitlistStatus;

// "expira em 5 h" a partir do LocalDateTime do backend (lido como horário local).
function describeExpiration(dateTime: string | null): string {
  if (!dateTime) return '';
  const ms = Date.parse(dateTime) - Date.now();
  if (Number.isNaN(ms)) return '';
  if (ms <= 0) return 'reserva expirada';
  const hours = Math.floor(ms / 3_600_000);
  return hours >= 1
    ? `expira em ${hours} h`
    : `expira em ${Math.max(1, Math.round(ms / 60_000))} min`;
}

// RN30: prioridade só pelo Admin, com motivo e justificativa.
function PriorityDialog({ entry, onClose }: { entry: WaitlistEntryResponse; onClose(): void }) {
  const [reason, setReason] = useState<PriorityReason | ''>('');
  const [justification, setJustification] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      waitlistService.setPriority(entry.id, {
        reason: reason as PriorityReason,
        justification: justification.trim(),
      }),
    onSuccess: onClose,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (reason && justification.trim()) mutation.mutate();
  };
  return (
    <Modal
      open
      title="Dar prioridade"
      description={`${entry.beneficiaryName ?? ''} passa à frente na fila de ${entry.equipmentTypeDescription ?? ''}.`}
      onClose={onClose}
      size="sm"
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <SelectField
          label="Motivo"
          value={reason}
          placeholder="Selecione"
          onChange={(e) => setReason(e.target.value as PriorityReason | '')}
          options={(Object.keys(PRIORITY_REASON_LABEL) as PriorityReason[]).map((r) => ({
            value: r,
            label: PRIORITY_REASON_LABEL[r],
          }))}
          error={submitted && !reason ? 'Escolha o motivo.' : undefined}
        />
        <TextAreaField
          label="Justificativa"
          value={justification}
          maxLength={500}
          onChange={(e) => setJustification(e.target.value)}
          error={submitted && !justification.trim() ? 'Informe a justificativa.' : undefined}
        />
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Dar prioridade
          </Button>
        </div>
      </form>
    </Modal>
  );
}

type Action = {
  kind: 'priority' | 'clearPriority' | 'decline' | 'remove' | 'loan';
  entry: WaitlistEntryResponse;
};

function EntryRow({
  entry,
  onAction,
}: {
  entry: WaitlistEntryResponse;
  onAction(action: Action): void;
}) {
  const { isAdmin } = usePermissions();
  const active = entry.status === 'AGUARDANDO' || entry.status === 'RESERVADO';
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-label={entry.position ? `${entry.position}º da fila` : undefined}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-field text-sm font-bold tabular-nums text-primary"
        >
          {entry.position ?? '—'}
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-ink">
            {entry.beneficiaryId ? (
              <Link to={`/beneficiarios/${entry.beneficiaryId}`} className="hover:underline">
                {entry.beneficiaryName}
              </Link>
            ) : (
              entry.beneficiaryName
            )}
          </p>
          <p className="text-xs text-muted-fg">
            Pedido em {formatDate(entry.originalRequestedAt?.slice(0, 10))}
            {entry.beneficiaryPhone ? ` · ${entry.beneficiaryPhone}` : ''}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <WaitlistStatusBadge status={entry.status} />
            {entry.priority && entry.priorityReason && (
              <Badge tone="warning">
                Prioridade: {PRIORITY_REASON_LABEL[entry.priorityReason]}
              </Badge>
            )}
            {entry.status === 'RESERVADO' && (
              <Badge tone="info" dot={false}>
                {entry.reservedPatrimonyNumber} · {describeExpiration(entry.reservationExpiresAt)}
              </Badge>
            )}
          </div>
          {entry.removedReason && (
            <p className="mt-1 text-xs text-muted-fg">{entry.removedReason}</p>
          )}
          {entry.closedAt && !entry.removedReason && (
            <p className="mt-1 text-xs text-muted-fg">
              Encerrada em {formatDateTime(entry.closedAt)}
            </p>
          )}
        </div>
      </div>
      {active && (
        <div className="flex flex-wrap gap-2">
          {entry.status === 'RESERVADO' && (
            <>
              <Button size="sm" onClick={() => onAction({ kind: 'loan', entry })}>
                Registrar retirada
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onAction({ kind: 'decline', entry })}
              >
                Recusou
              </Button>
            </>
          )}
          {isAdmin &&
            (entry.priority ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onAction({ kind: 'clearPriority', entry })}
              >
                Tirar prioridade
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onAction({ kind: 'priority', entry })}
              >
                Prioridade
              </Button>
            ))}
          <Button size="sm" variant="ghost" onClick={() => onAction({ kind: 'remove', entry })}>
            Remover
          </Button>
        </div>
      )}
    </li>
  );
}

// RF06: fila por tipo (RN29), prioridade (RN30), reserva automática de 48 h (RN32) e recusa (RN33).
export function WaitlistPage() {
  const { isAdmin } = usePermissions();
  const navigate = useNavigate();
  const [type, setType] = useState<EquipmentType | ''>('');
  const [status, setStatus] = useState<StatusFilter>('ativas');
  const [enqueueing, setEnqueueing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const close = () => setAction(null);

  const query = useQuery({
    queryKey: ['waitlist', { type, status }],
    queryFn: () =>
      waitlistService.list({
        type: type || undefined,
        status: status === 'ativas' ? undefined : status,
      }),
  });
  const clearPriority = useRefreshingMutation({
    mutationFn: (id: number) => waitlistService.clearPriority(id),
    onSuccess: close,
  });
  const decline = useRefreshingMutation({
    mutationFn: (id: number) => waitlistService.decline(id),
    onSuccess: close,
  });
  const remove = useRefreshingMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      waitlistService.remove(id, reason),
    onSuccess: close,
  });

  const groups = EQUIPMENT_TYPES.map((t) => ({
    type: t,
    entries: (query.data ?? []).filter((e) => e.equipmentType === t),
  })).filter((g) => g.entries.length > 0);

  return (
    <>
      <PageHeader
        title="Fila de espera"
        description="Quem aguarda cada tipo de equipamento. Ao devolver ou liberar um item, o primeiro da fila recebe a reserva automaticamente."
        actions={
          <Button onClick={() => setEnqueueing(true)} iconLeft={<Plus className="size-4" />}>
            Incluir na fila
          </Button>
        }
      />
      <div className="flex flex-col gap-6">
        {isAdmin && <AllocationAssistant />}
        {notice && <Alert tone="success">{notice}</Alert>}
        <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
          <SelectField
            label="Tipo"
            value={type}
            placeholder="Todos"
            onChange={(e) => setType(e.target.value as EquipmentType | '')}
            options={EQUIPMENT_TYPES.map((t) => ({ value: t, label: EQUIPMENT_TYPE_LABEL[t] }))}
          />
          <SelectField
            label="Situação"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusFilter)}
            options={[
              { value: 'ativas', label: 'Aguardando e reservadas' },
              { value: 'AGUARDANDO', label: 'Aguardando' },
              { value: 'RESERVADO', label: 'Reservadas' },
              { value: 'ATENDIDO', label: 'Atendidas' },
              { value: 'REMOVIDO', label: 'Removidas' },
            ]}
          />
        </div>
        {query.isPending && <LoadingState />}
        {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
        {query.data && groups.length === 0 && (
          <EmptyState title="Fila vazia" description="Ninguém nesta situação no momento." />
        )}
        {groups.map((group) => (
          <Card key={group.type} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-ink">{EQUIPMENT_TYPE_LABEL[group.type]}</h2>
              <p className="text-sm text-muted-fg">
                {group.entries.filter((e) => e.status === 'AGUARDANDO').length} aguardando ·{' '}
                {group.entries.filter((e) => e.status === 'RESERVADO').length} com reserva
              </p>
            </div>
            <ol className="flex flex-col gap-2">
              {group.entries.map((entry) => (
                <EntryRow key={entry.id} entry={entry} onAction={setAction} />
              ))}
            </ol>
          </Card>
        ))}
      </div>

      {enqueueing && (
        <EnqueueDialog
          onClose={() => setEnqueueing(false)}
          onEnqueued={(entry) =>
            setNotice(
              entry.status === 'RESERVADO'
                ? `${entry.beneficiaryName} entrou na fila e já recebeu a reserva de ${entry.reservedPatrimonyNumber}.`
                : `${entry.beneficiaryName} entrou na fila (${entry.position ?? '—'}º para ${entry.equipmentTypeDescription}).`,
            )
          }
        />
      )}
      {action?.kind === 'priority' && <PriorityDialog entry={action.entry} onClose={close} />}
      {action?.kind === 'loan' && action.entry.beneficiaryId && (
        <NewLoanDialog
          initialBeneficiary={{
            id: action.entry.beneficiaryId,
            fullName: action.entry.beneficiaryName ?? '',
            maskedCpf: null,
          }}
          onClose={close}
          onCreated={(loan) => navigate(`/emprestimos?emprestimo=${loan.id}`)}
        />
      )}
      <ConfirmDialog
        open={action?.kind === 'clearPriority'}
        title="Tirar prioridade"
        message="A posição volta à ordem de chegada."
        confirmLabel="Tirar prioridade"
        loading={clearPriority.isPending}
        error={clearPriority.isError ? errorMessage(clearPriority.error) : null}
        onConfirm={() => action && clearPriority.mutate(action.entry.id)}
        onClose={close}
      />
      <ConfirmDialog
        open={action?.kind === 'decline'}
        title="Beneficiário recusou a reserva"
        message="O item vai para o próximo da fila e o beneficiário volta ao fim. Duas recusas ou expirações seguidas tiram o beneficiário da fila (RN33)."
        confirmLabel="Registrar recusa"
        loading={decline.isPending}
        error={decline.isError ? errorMessage(decline.error) : null}
        onConfirm={() => action && decline.mutate(action.entry.id)}
        onClose={close}
      />
      <ReasonDialog
        open={action?.kind === 'remove'}
        title="Remover da fila"
        description="Se houver reserva, o item vai para o próximo da fila."
        confirmLabel="Remover"
        tone="danger"
        loading={remove.isPending}
        error={remove.isError ? errorMessage(remove.error) : null}
        onConfirm={(reason) => action && remove.mutate({ id: action.entry.id, reason })}
        onClose={close}
      />
    </>
  );
}
