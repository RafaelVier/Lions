import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Pencil, Repeat, ShieldCheck } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Badge,
  Button,
  Card,
  CheckboxField,
  ConfirmDialog,
  DetailList,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
  ReasonDialog,
  StatusBadge,
  Table,
  Tabs,
  Td,
  TextField,
  Th,
  Tr,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { BeneficiaryFormDialog } from '@/features/beneficiaries/BeneficiaryFormDialog';
import { LoanDetailDialog } from '@/features/loans/LoanDetailDialog';
import { NewLoanDialog } from '@/features/loans/NewLoanDialog';
import {
  OccurrenceStatusBadge,
  OrderStatusBadge,
  WaitlistStatusBadge,
} from '@/features/shared/badges';
import { EnqueueDialog } from '@/features/waitlist/EnqueueDialog';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { formatDate, formatDateTime } from '@/lib/format';
import { beneficiaryService, occurrenceService } from '@/services/beneficiary.service';
import type {
  BeneficiaryHistoryResponse,
  BeneficiaryResponse,
  NotificationChannel,
} from '@/types/api';
import { NOTIFICATION_CHANNELS, NOTIFICATION_CHANNEL_LABEL } from '@/types/api';

type Dialog = 'edit' | 'consent' | 'inactivate' | 'reactivate' | 'anonymize' | 'loan' | 'queue';

// RN07/RN47: renovação do consentimento e dos canais autorizados.
function ConsentDialog({
  beneficiary,
  onClose,
}: {
  beneficiary: BeneficiaryResponse;
  onClose(): void;
}) {
  const [channels, setChannels] = useState<NotificationChannel[]>(
    beneficiary.notificationChannels ?? [],
  );
  const [givenBy, setGivenBy] = useState(beneficiary.consentGivenBy ?? '');
  const [accepted, setAccepted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      beneficiaryService.updateConsent(beneficiary.id, {
        consentGranted: true,
        notificationChannels: channels,
        consentGivenBy: givenBy.trim() || null,
      }),
    onSuccess: onClose,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (accepted) mutation.mutate();
  };
  return (
    <Modal
      open
      title="Consentimento (LGPD)"
      description="Registra um novo consentimento com data e hora."
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-4" role="group" aria-label="Canais de aviso autorizados">
          {NOTIFICATION_CHANNELS.map((c) => (
            <CheckboxField
              key={c}
              label={NOTIFICATION_CHANNEL_LABEL[c]}
              checked={channels.includes(c)}
              onChange={(e) =>
                setChannels((current) =>
                  e.target.checked ? [...current, c] : current.filter((x) => x !== c),
                )
              }
            />
          ))}
        </div>
        <TextField
          label="Quem deu o consentimento"
          value={givenBy}
          onChange={(e) => setGivenBy(e.target.value)}
        />
        <CheckboxField
          label="O beneficiário (ou responsável) autoriza o uso dos dados e o envio de avisos pelos canais marcados."
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          error={submitted && !accepted ? 'Confirme o consentimento.' : undefined}
        />
        <Alert tone="info">
          Para revogar o consentimento, o administrador deve anonimizar o cadastro.
        </Alert>
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Registrar consentimento
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function HistoryTabs({ history }: { history: BeneficiaryHistoryResponse }) {
  const { isAdmin } = usePermissions();
  const [tab, setTab] = useState<'loans' | 'orders' | 'waitlist' | 'occurrences'>('loans');
  const [loanId, setLoanId] = useState<number | null>(null);
  const [resolving, setResolving] = useState<number | null>(null);
  const resolve = useRefreshingMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) => occurrenceService.resolve(id, note),
    onSuccess: () => setResolving(null),
  });

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-bold text-ink">Histórico</h2>
      <Tabs
        label="Histórico do beneficiário"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'loans', label: 'Empréstimos', count: history.loans.length },
          { value: 'orders', label: 'Solicitações', count: history.orders.length },
          { value: 'waitlist', label: 'Fila de espera', count: history.waitlist.length },
          { value: 'occurrences', label: 'Ocorrências', count: history.occurrences.length },
        ]}
      />
      {tab === 'loans' &&
        (history.loans.length === 0 ? (
          <EmptyState title="Nenhum empréstimo" />
        ) : (
          <Table caption="Empréstimos do beneficiário" minWidth={640}>
            <thead>
              <tr>
                <Th>Nº</Th>
                <Th>Equipamento</Th>
                <Th>Retirada</Th>
                <Th>Devolução</Th>
                <Th>Situação</Th>
                <Th>
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {history.loans.map((l) => (
                <Tr key={l.id}>
                  <Td className="tabular-nums text-muted-fg">{l.id}</Td>
                  <Td>
                    {l.patrimonyNumber}
                    <span className="block text-xs text-muted-fg">
                      {l.equipmentTypeDescription}
                    </span>
                  </Td>
                  <Td className="tabular-nums">{formatDate(l.loanDate)}</Td>
                  <Td className="tabular-nums">
                    {l.returnedAt
                      ? formatDateTime(l.returnedAt)
                      : `prevista ${formatDate(l.expectedReturnDate)}`}
                  </Td>
                  <Td>
                    <StatusBadge kind="loan" status={l.status} />
                  </Td>
                  <Td className="text-right">
                    <Button size="sm" variant="secondary" onClick={() => setLoanId(l.id)}>
                      Abrir
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ))}
      {tab === 'orders' &&
        (history.orders.length === 0 ? (
          <EmptyState title="Nenhuma solicitação" />
        ) : (
          <ul className="flex flex-col gap-2">
            {history.orders.map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">
                    Nº {o.id} · {o.equipmentTypeDescription}
                  </p>
                  <p className="text-xs text-muted-fg">
                    {formatDateTime(o.createdAt)}
                    {o.rejectionReason ? ` · ${o.rejectionReason}` : ''}
                  </p>
                </div>
                <OrderStatusBadge status={o.status} />
              </li>
            ))}
          </ul>
        ))}
      {tab === 'waitlist' &&
        (history.waitlist.length === 0 ? (
          <EmptyState title="Nunca esteve na fila" />
        ) : (
          <ul className="flex flex-col gap-2">
            {history.waitlist.map((w) => (
              <li
                key={w.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {w.equipmentTypeDescription}
                    {w.position ? ` · ${w.position}º na fila` : ''}
                    {w.reservedPatrimonyNumber ? ` · reservado ${w.reservedPatrimonyNumber}` : ''}
                  </p>
                  <p className="text-xs text-muted-fg">
                    Entrou em {formatDateTime(w.queuedAt)}
                    {w.removedReason ? ` · ${w.removedReason}` : ''}
                  </p>
                </div>
                <WaitlistStatusBadge status={w.status} />
              </li>
            ))}
          </ul>
        ))}
      {tab === 'occurrences' &&
        (history.occurrences.length === 0 ? (
          <EmptyState title="Nenhuma ocorrência" />
        ) : (
          <ul className="flex flex-col gap-2">
            {history.occurrences.map((o) => (
              <li
                key={o.id}
                className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {o.typeDescription} · {formatDateTime(o.createdAt)}
                    {o.automatic ? ' · automática' : ''}
                  </p>
                  <OccurrenceStatusBadge status={o.status} />
                </div>
                <p className="text-sm text-ink">{o.description}</p>
                {o.resolutionNote && (
                  <p className="text-xs text-muted-fg">
                    Resolvida por {o.resolvedBy} em {formatDateTime(o.resolvedAt)}:{' '}
                    {o.resolutionNote}
                  </p>
                )}
                {isAdmin && o.status === 'ABERTA' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-fit"
                    onClick={() => setResolving(o.id)}
                  >
                    Resolver ocorrência
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ))}
      {loanId !== null && <LoanDetailDialog loanId={loanId} onClose={() => setLoanId(null)} />}
      <ReasonDialog
        open={resolving !== null}
        title="Resolver ocorrência"
        description="Com todas as ocorrências resolvidas, o beneficiário volta a poder pegar empréstimos (RN20)."
        label="Nota de resolução"
        confirmLabel="Resolver"
        maxLength={1000}
        loading={resolve.isPending}
        error={resolve.isError ? errorMessage(resolve.error) : null}
        onConfirm={(note) => resolving !== null && resolve.mutate({ id: resolving, note })}
        onClose={() => setResolving(null)}
      />
    </Card>
  );
}

// RF02 (dados, consentimento, inativação, anonimização) e RF09 (histórico consolidado).
export function BeneficiaryDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { isAdmin } = usePermissions();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const query = useQuery({
    queryKey: ['beneficiaries', id, 'history'],
    queryFn: () => beneficiaryService.history(id),
    enabled: Number.isInteger(id) && id > 0,
  });
  const inactivate = useRefreshingMutation({
    mutationFn: (reason: string) => beneficiaryService.inactivate(id, reason),
    onSuccess: close,
  });
  const reactivate = useRefreshingMutation({
    mutationFn: () => beneficiaryService.reactivate(id),
    onSuccess: close,
  });
  const anonymize = useRefreshingMutation({
    mutationFn: () => beneficiaryService.anonymize(id),
    onSuccess: close,
  });

  const b = query.data?.beneficiary;
  const restriction = query.data?.restriction;

  return (
    <>
      <PageHeader
        title={b?.fullName ?? 'Beneficiário'}
        description={
          b ? `CPF ${b.maskedCpf ?? '—'}${b.age !== null ? ` · ${b.age} anos` : ''}` : undefined
        }
        back={{ to: '/beneficiarios', label: 'Voltar aos beneficiários' }}
        actions={
          b &&
          !b.anonymized && (
            <>
              {b.active && (
                <>
                  <Button
                    onClick={() => setDialog('loan')}
                    disabled={restriction?.blocked}
                    iconLeft={<Repeat className="size-4" />}
                  >
                    Novo empréstimo
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setDialog('queue')}
                    disabled={restriction?.blocked}
                    iconLeft={<ClipboardList className="size-4" />}
                  >
                    Incluir na fila
                  </Button>
                </>
              )}
              <Button
                variant="secondary"
                onClick={() => setDialog('edit')}
                iconLeft={<Pencil className="size-4" />}
              >
                Editar
              </Button>
              <Button
                variant="secondary"
                onClick={() => setDialog('consent')}
                iconLeft={<ShieldCheck className="size-4" />}
              >
                Consentimento
              </Button>
            </>
          )
        }
      />
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {b && restriction && query.data && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-2">
            {b.anonymized ? (
              <Badge tone="muted">Anonimizado</Badge>
            ) : b.active ? (
              <Badge tone="success">Ativo</Badge>
            ) : (
              <Badge tone="muted">Inativo</Badge>
            )}
            {b.requiresLegalGuardian && <Badge tone="info">Exige responsável legal</Badge>}
            {restriction.hasOpenLoan && <Badge tone="primary">Com empréstimo em aberto</Badge>}
          </div>
          {restriction.blocked && !b.anonymized && (
            <Alert tone="warning" title="Bloqueado para novos empréstimos e para a fila">
              <ul className="list-disc pl-4">
                {restriction.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </Alert>
          )}
          {!b.active && b.inactivationReason && (
            <Alert tone="info">
              Inativado em {formatDateTime(b.inactivatedAt)}: {b.inactivationReason}
            </Alert>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="flex flex-col gap-4">
              <h2 className="text-lg font-bold text-ink">Dados e contato</h2>
              <DetailList
                items={[
                  { label: 'Nascimento', value: formatDate(b.birthDate) },
                  { label: 'Telefone (WhatsApp)', value: b.phone },
                  { label: 'E-mail', value: b.email },
                  { label: 'CEP', value: b.cep },
                  {
                    label: 'Endereço',
                    value: b.street
                      ? `${b.street}, ${b.number ?? ''}${b.complement ? ` — ${b.complement}` : ''} · ${b.neighborhood ?? ''}, ${b.city ?? ''}/${b.state ?? ''}`
                      : null,
                    wide: true,
                  },
                  {
                    label: 'Contato alternativo',
                    value: b.alternativeContactName
                      ? `${b.alternativeContactName}${b.alternativeContactRelationship ? ` (${b.alternativeContactRelationship})` : ''} · ${b.alternativeContactPhone ?? ''}`
                      : null,
                    wide: true,
                  },
                  { label: 'Observações', value: b.notes, wide: true },
                ]}
              />
            </Card>
            <Card className="flex flex-col gap-4">
              <h2 className="text-lg font-bold text-ink">Responsável e LGPD</h2>
              <DetailList
                items={[
                  {
                    label: 'Responsável legal',
                    value: b.legalGuardianName
                      ? `${b.legalGuardianName}${b.legalGuardianRelationship ? ` (${b.legalGuardianRelationship})` : ''} · CPF ${b.legalGuardianCpf ?? ''}`
                      : b.requiresLegalGuardian
                        ? 'Não informado'
                        : 'Não se aplica',
                    wide: true,
                  },
                  {
                    label: 'Consentimento',
                    value: b.consentGranted
                      ? `Sim, em ${formatDateTime(b.consentTimestamp)}`
                      : 'Não',
                  },
                  { label: 'Dado por', value: b.consentGivenBy },
                  {
                    label: 'Canais autorizados',
                    value: (b.notificationChannels ?? [])
                      .map((c) => NOTIFICATION_CHANNEL_LABEL[c])
                      .join(', '),
                    wide: true,
                  },
                  { label: 'Cadastrado em', value: formatDateTime(b.createdAt) },
                ]}
              />
              {isAdmin && !b.anonymized && (
                <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                  {b.active ? (
                    <Button size="sm" variant="secondary" onClick={() => setDialog('inactivate')}>
                      Inativar
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => setDialog('reactivate')}>
                      Reativar
                    </Button>
                  )}
                  <Button size="sm" variant="danger" onClick={() => setDialog('anonymize')}>
                    Anonimizar (LGPD)
                  </Button>
                </div>
              )}
            </Card>
          </div>

          <HistoryTabs history={query.data} />
        </div>
      )}

      {b && dialog === 'edit' && (
        <BeneficiaryFormDialog beneficiary={b} onClose={close} onSaved={close} />
      )}
      {b && dialog === 'consent' && <ConsentDialog beneficiary={b} onClose={close} />}
      {b && dialog === 'loan' && (
        <NewLoanDialog
          initialBeneficiary={{ id: b.id, fullName: b.fullName, maskedCpf: b.maskedCpf }}
          onClose={close}
          onCreated={(loan) => navigate(`/emprestimos?emprestimo=${loan.id}`)}
        />
      )}
      {b && dialog === 'queue' && (
        <EnqueueDialog
          initialBeneficiary={{ id: b.id, fullName: b.fullName, maskedCpf: b.maskedCpf }}
          onClose={close}
        />
      )}
      <ReasonDialog
        open={dialog === 'inactivate'}
        title="Inativar beneficiário"
        description="Só é possível sem empréstimo em aberto (RN08). Ele sai das filas de espera."
        confirmLabel="Inativar"
        tone="danger"
        loading={inactivate.isPending}
        error={inactivate.isError ? errorMessage(inactivate.error) : null}
        onConfirm={(reason) => inactivate.mutate(reason)}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog === 'reactivate'}
        title="Reativar beneficiário"
        message="O beneficiário volta a poder receber empréstimos e entrar na fila."
        confirmLabel="Reativar"
        loading={reactivate.isPending}
        error={reactivate.isError ? errorMessage(reactivate.error) : null}
        onConfirm={() => reactivate.mutate()}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog === 'anonymize'}
        title="Anonimizar beneficiário"
        tone="danger"
        message="Nome, CPF, endereço e contatos serão apagados de forma definitiva. O histórico de empréstimos é mantido sem os dados pessoais (RN59). Esta ação não pode ser desfeita."
        confirmLabel="Anonimizar definitivamente"
        loading={anonymize.isPending}
        error={anonymize.isError ? errorMessage(anonymize.error) : null}
        onConfirm={() => anonymize.mutate()}
        onClose={close}
      />
    </>
  );
}
