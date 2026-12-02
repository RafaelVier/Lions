import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCheck, MessageCircle } from 'lucide-react';
import { Link } from 'react-router';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SelectField,
  Table,
  Tabs,
  Td,
  Th,
  Tr,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { NotificationStatusBadge } from '@/features/shared/badges';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { formatDate, formatDateTime } from '@/lib/format';
import { notificationService } from '@/services/admin.service';
import type { NotificationStatus, NotificationType, RecipientType } from '@/types/api';
import {
  EQUIPMENT_TYPE_LABEL,
  NOTIFICATION_CHANNEL_LABEL,
  NOTIFICATION_STATUS_LABEL,
  NOTIFICATION_TYPE_LABEL,
  RECIPIENT_TYPE_LABEL,
} from '@/types/api';

type Tab = 'manual' | 'historico' | 'resumo';

// RN48: depois das tentativas automáticas a equipe contata a pessoa e marca como feito.
function ManualContacts() {
  const query = useQuery({
    queryKey: ['notifications', 'manual'],
    queryFn: notificationService.manualContacts,
  });
  const complete = useRefreshingMutation({
    mutationFn: (id: number) => notificationService.complete(id),
  });
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data.length === 0) {
    return (
      <EmptyState
        title="Nenhum contato pendente"
        description="Os avisos que não puderam ser enviados aparecem aqui."
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {complete.isError && <Alert tone="danger">{errorMessage(complete.error)}</Alert>}
      <ul className="grid gap-3 lg:grid-cols-2">
        {query.data.map((n) => (
          <li
            key={n.id}
            className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">
                  {n.beneficiaryId ? (
                    <Link to={`/beneficiarios/${n.beneficiaryId}`} className="hover:underline">
                      {n.beneficiaryName}
                    </Link>
                  ) : (
                    RECIPIENT_TYPE_LABEL[n.recipientType]
                  )}
                </p>
                <p className="text-xs text-muted-fg">
                  {n.typeDescription} · {n.beneficiaryPhone ?? ''} · {n.attempts} tentativa(s)
                </p>
              </div>
              <Badge tone="warning">Contato manual</Badge>
            </div>
            <p className="rounded-lg bg-field px-3 py-2 text-sm text-ink">{n.message}</p>
            {n.lastError && <p className="text-xs text-muted-fg">Último erro: {n.lastError}</p>}
            <div className="flex flex-wrap gap-2">
              {n.waLink && (
                <a
                  href={n.waLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <MessageCircle aria-hidden="true" className="size-4 text-success" />
                  Abrir WhatsApp
                </a>
              )}
              <Button
                size="sm"
                onClick={() => complete.mutate(n.id)}
                loading={complete.isPending && complete.variables === n.id}
                iconLeft={<CheckCheck className="size-4" />}
              >
                Marcar como contatado
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function History() {
  const [status, setStatus] = useState<NotificationStatus | ''>('');
  const [type, setType] = useState<NotificationType | ''>('');
  const [recipient, setRecipient] = useState<RecipientType | ''>('');
  const query = useQuery({
    queryKey: ['notifications', 'list', { status, type, recipient }],
    queryFn: () =>
      notificationService.list({
        status: status || undefined,
        type: type || undefined,
        recipient: recipient || undefined,
      }),
  });
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          label="Situação"
          value={status}
          placeholder="Todas"
          onChange={(e) => setStatus(e.target.value as NotificationStatus | '')}
          options={(Object.keys(NOTIFICATION_STATUS_LABEL) as NotificationStatus[]).map((s) => ({
            value: s,
            label: NOTIFICATION_STATUS_LABEL[s],
          }))}
        />
        <SelectField
          label="Tipo"
          value={type}
          placeholder="Todos"
          onChange={(e) => setType(e.target.value as NotificationType | '')}
          options={(Object.keys(NOTIFICATION_TYPE_LABEL) as NotificationType[]).map((t) => ({
            value: t,
            label: NOTIFICATION_TYPE_LABEL[t],
          }))}
        />
        <SelectField
          label="Destinatário"
          value={recipient}
          placeholder="Todos"
          onChange={(e) => setRecipient(e.target.value as RecipientType | '')}
          options={(Object.keys(RECIPIENT_TYPE_LABEL) as RecipientType[]).map((r) => ({
            value: r,
            label: RECIPIENT_TYPE_LABEL[r],
          }))}
        />
      </div>
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && <EmptyState title="Nenhuma notificação" />}
      {query.data && query.data.length > 0 && (
        <Table caption="Notificações enviadas" minWidth={860}>
          <thead>
            <tr>
              <Th>Data</Th>
              <Th>Destinatário</Th>
              <Th>Canal</Th>
              <Th>Tipo</Th>
              <Th>Mensagem</Th>
              <Th>Situação</Th>
            </tr>
          </thead>
          <tbody>
            {query.data.map((n) => (
              <Tr key={n.id}>
                <Td className="whitespace-nowrap tabular-nums text-xs">
                  {formatDateTime(n.createdAt)}
                </Td>
                <Td>{n.beneficiaryName ?? RECIPIENT_TYPE_LABEL[n.recipientType]}</Td>
                <Td>{n.channel ? NOTIFICATION_CHANNEL_LABEL[n.channel] : '—'}</Td>
                <Td>{n.typeDescription}</Td>
                <Td className="max-w-sm text-xs">{n.message}</Td>
                <Td>
                  <NotificationStatusBadge status={n.status} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}

// RN49: resumo do dia para o administrador.
function DailySummary() {
  const query = useQuery({
    queryKey: ['notifications', 'daily'],
    queryFn: notificationService.dailySummary,
  });
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const s = query.data;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="flex flex-col gap-2">
        <h2 className="font-bold text-ink">Empréstimos em atraso ({s.overdueLoans.length})</h2>
        {s.overdueLoans.length === 0 ? (
          <p className="text-sm text-muted-fg">Nenhum.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {s.overdueLoans.map((l) => (
              <li key={l.loanId}>
                <Link
                  to={`/emprestimos?emprestimo=${l.loanId}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {l.beneficiaryName}
                </Link>{' '}
                · {l.patrimonyNumber} · {l.daysOverdue} dia(s)
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="font-bold text-ink">
          Manutenções em andamento ({s.openMaintenances.length})
        </h2>
        {s.openMaintenances.length === 0 ? (
          <p className="text-sm text-muted-fg">Nenhuma.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {s.openMaintenances.map((m) => (
              <li key={m.maintenanceId}>
                <Link
                  to={`/manutencoes?manutencao=${m.maintenanceId}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {m.patrimonyNumber}
                </Link>{' '}
                · {m.daysOpen} dia(s) · {m.technicalResponsible ?? 'sem responsável'}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="font-bold text-ink">Reservas expiradas ({s.expiredReservations.length})</h2>
        {s.expiredReservations.length === 0 ? (
          <p className="text-sm text-muted-fg">Nenhuma.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {s.expiredReservations.map((r) => (
              <li key={r.waitlistEntryId}>
                {r.beneficiaryName} · {EQUIPMENT_TYPE_LABEL[r.equipmentType]} ·{' '}
                {formatDateTime(r.expiredAt)}
                {r.removedFromWaitlist ? ' · saiu da fila' : ''}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="font-bold text-ink">Preventivas pendentes ({s.preventiveDue.length})</h2>
        {s.preventiveDue.length === 0 ? (
          <p className="text-sm text-muted-fg">Nenhuma.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {s.preventiveDue.map((p) => (
              <li key={p.equipmentId}>
                {p.patrimonyNumber} · {p.reason}
                {p.lastMaintenanceDate ? ` (última em ${formatDate(p.lastMaintenanceDate)})` : ''}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// RF12: avisos de vencimento, atraso e reserva enviados por WhatsApp, SMS ou e-mail.
export function NotificationsPage() {
  const { isAdmin } = usePermissions();
  const [tab, setTab] = useState<Tab>('manual');
  const manual = useQuery({
    queryKey: ['notifications', 'manual'],
    queryFn: notificationService.manualContacts,
  });
  return (
    <>
      <PageHeader
        title="Notificações"
        description="Avisos automáticos de vencimento, atraso, renovação e reserva. Os que falharam ficam para contato manual."
      />
      <Tabs
        label="Seções de notificações"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'manual', label: 'Contato manual', count: manual.data?.length },
          { value: 'historico', label: 'Histórico' },
          ...(isAdmin ? [{ value: 'resumo' as const, label: 'Resumo diário' }] : []),
        ]}
      />
      {tab === 'manual' && <ManualContacts />}
      {tab === 'historico' && <History />}
      {tab === 'resumo' && isAdmin && <DailySummary />}
    </>
  );
}
