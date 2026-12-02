import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Archive, Pencil, QrCode, Repeat, Wrench } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Button,
  Card,
  DetailList,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
  SelectField,
  StatusBadge,
  Table,
  Tabs,
  Td,
  TextAreaField,
  Th,
  Tr,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { EquipmentForm } from '@/features/equipment/EquipmentForm';
import { QrLabelDialog } from '@/features/equipment/QrLabelDialog';
import { LoanDetailDialog } from '@/features/loans/LoanDetailDialog';
import { NewLoanDialog } from '@/features/loans/NewLoanDialog';
import { MaintenanceDetailDialog } from '@/features/maintenance/MaintenanceDetailDialog';
import { OpenMaintenanceDialog } from '@/features/maintenance/OpenMaintenanceDialog';
import { MaintenanceStatusBadge } from '@/features/shared/badges';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { equipmentService } from '@/services/equipment.service';
import type {
  EquipmentOperation,
  EquipmentResponse,
  EquipmentScanResponse,
  WriteOffReason,
} from '@/types/api';
import { WRITE_OFF_REASON_LABEL } from '@/types/api';

type Dialog =
  | { kind: 'edit' }
  | { kind: 'qr' }
  | { kind: 'writeOff' }
  | { kind: 'loan' }
  | { kind: 'newLoan' }
  | { kind: 'maintenance' }
  | { kind: 'openMaintenance' };

function WriteOffDialog({ equipment, onClose }: { equipment: EquipmentResponse; onClose(): void }) {
  const [reason, setReason] = useState<WriteOffReason | ''>('');
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      equipmentService.writeOff(equipment.id, {
        reason: reason as WriteOffReason,
        notes: notes.trim() || null,
      }),
    onSuccess: onClose,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (reason) mutation.mutate();
  };
  return (
    <Modal
      open
      title={`Dar baixa em ${equipment.patrimonyNumber}`}
      description="O item sai do acervo de forma definitiva (RN13)."
      onClose={onClose}
      size="sm"
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <SelectField
          label="Motivo da baixa"
          value={reason}
          placeholder="Selecione"
          onChange={(e) => setReason(e.target.value as WriteOffReason | '')}
          options={(Object.keys(WRITE_OFF_REASON_LABEL) as WriteOffReason[]).map((r) => ({
            value: r,
            label: WRITE_OFF_REASON_LABEL[r],
          }))}
          error={submitted && !reason ? 'Escolha o motivo.' : undefined}
        />
        <TextAreaField
          label="Observações"
          value={notes}
          maxLength={500}
          onChange={(e) => setNotes(e.target.value)}
        />
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button type="submit" variant="danger" loading={mutation.isPending}>
            Confirmar baixa
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EditDialog({ equipment, onClose }: { equipment: EquipmentResponse; onClose(): void }) {
  const mutation = useRefreshingMutation({
    mutationFn: (req: Parameters<typeof equipmentService.update>[1]) =>
      equipmentService.update(equipment.id, req),
    onSuccess: onClose,
  });
  return (
    <Modal open title={`Editar ${equipment.patrimonyNumber}`} onClose={onClose} size="lg">
      <EquipmentForm
        equipment={equipment}
        submitLabel="Salvar alterações"
        loading={mutation.isPending}
        error={mutation.isError ? errorMessage(mutation.error) : null}
        onSubmit={(req) => mutation.mutate(req)}
        onCancel={onClose}
      />
    </Modal>
  );
}

function History({ equipmentId }: { equipmentId: number }) {
  const [tab, setTab] = useState<'loans' | 'maintenances'>('loans');
  const [loanId, setLoanId] = useState<number | null>(null);
  const [maintenanceId, setMaintenanceId] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ['equipment', equipmentId, 'history'],
    queryFn: () => equipmentService.history(equipmentId),
  });
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const h = query.data;
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-lg font-bold text-ink">Histórico</h2>
        <p className="text-sm text-muted-fg">
          {h.loanCount} empréstimo(s) · manutenção total {formatCurrency(h.totalMaintenanceCost)}
        </p>
      </div>
      <Tabs
        label="Histórico do equipamento"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'loans', label: 'Empréstimos', count: h.loans.length },
          { value: 'maintenances', label: 'Manutenções', count: h.maintenances.length },
        ]}
      />
      {tab === 'loans' &&
        (h.loans.length === 0 ? (
          <EmptyState title="Ainda não foi emprestado" />
        ) : (
          <Table caption="Empréstimos do equipamento" minWidth={640}>
            <thead>
              <tr>
                <Th>Nº</Th>
                <Th>Beneficiário</Th>
                <Th>Retirada</Th>
                <Th>Devolução</Th>
                <Th>Situação</Th>
                <Th>
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {h.loans.map((l) => (
                <Tr key={l.id}>
                  <Td className="tabular-nums text-muted-fg">{l.id}</Td>
                  <Td>{l.beneficiaryName}</Td>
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
      {tab === 'maintenances' &&
        (h.maintenances.length === 0 ? (
          <EmptyState title="Nenhuma manutenção registrada" />
        ) : (
          <ul className="flex flex-col gap-2">
            {h.maintenances.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {m.typeDescription} · {formatDate(m.entryDate)}
                    {m.exitDate ? ` a ${formatDate(m.exitDate)}` : ''}
                  </p>
                  <p className="text-xs text-muted-fg">
                    {m.defectDescription} · {formatCurrency(m.totalCost)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <MaintenanceStatusBadge status={m.status} />
                  <Button size="sm" variant="secondary" onClick={() => setMaintenanceId(m.id)}>
                    Abrir
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ))}
      {loanId !== null && <LoanDetailDialog loanId={loanId} onClose={() => setLoanId(null)} />}
      {maintenanceId !== null && (
        <MaintenanceDetailDialog
          maintenanceId={maintenanceId}
          onClose={() => setMaintenanceId(null)}
        />
      )}
    </Card>
  );
}

const LOAN_OPERATIONS: EquipmentOperation[] = [
  'REGISTRAR_ASSINATURA',
  'REGISTRAR_DEVOLUCAO',
  'RENOVAR',
];

function Actions({ scan, onOpen }: { scan: EquipmentScanResponse; onOpen(dialog: Dialog): void }) {
  const ops = scan.availableOperations;
  const has = (op: EquipmentOperation) => ops.includes(op);
  return (
    <div className="flex flex-wrap gap-2">
      {has('EMPRESTAR') && (
        <Button
          onClick={() => onOpen({ kind: 'newLoan' })}
          iconLeft={<Repeat className="size-4" />}
        >
          Registrar empréstimo
        </Button>
      )}
      {scan.currentLoanId !== null && LOAN_OPERATIONS.some(has) && (
        <Button onClick={() => onOpen({ kind: 'loan' })} iconLeft={<Repeat className="size-4" />}>
          {has('REGISTRAR_ASSINATURA') ? 'Registrar assinatura' : 'Devolução ou renovação'}
        </Button>
      )}
      {has('ABRIR_MANUTENCAO') && (
        <Button
          variant="secondary"
          onClick={() => onOpen({ kind: 'openMaintenance' })}
          iconLeft={<Wrench className="size-4" />}
        >
          Abrir manutenção
        </Button>
      )}
      {scan.openMaintenanceId !== null && (has('LANCAR_CUSTO') || has('ENCERRAR_MANUTENCAO')) && (
        <Button
          variant="secondary"
          onClick={() => onOpen({ kind: 'maintenance' })}
          iconLeft={<Wrench className="size-4" />}
        >
          Ver manutenção
        </Button>
      )}
      {has('EDITAR') && (
        <Button
          variant="secondary"
          onClick={() => onOpen({ kind: 'edit' })}
          iconLeft={<Pencil className="size-4" />}
        >
          Editar
        </Button>
      )}
      {has('IMPRIMIR_QRCODE') && (
        <Button
          variant="secondary"
          onClick={() => onOpen({ kind: 'qr' })}
          iconLeft={<QrCode className="size-4" />}
        >
          Etiqueta QR
        </Button>
      )}
      {has('BAIXAR') && (
        <Button
          variant="danger"
          onClick={() => onOpen({ kind: 'writeOff' })}
          iconLeft={<Archive className="size-4" />}
        >
          Dar baixa
        </Button>
      )}
    </div>
  );
}

function EquipmentInfo({
  equipment,
  scan,
}: {
  equipment: EquipmentResponse;
  scan: EquipmentScanResponse | null;
}) {
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge kind="equipment" status={equipment.status} />
        <span className="text-sm text-muted-fg">{equipment.typeDescription}</span>
      </div>
      {equipment.photoUrl && (
        <img
          src={equipment.photoUrl}
          alt={`Foto do equipamento ${equipment.patrimonyNumber}`}
          className="max-h-56 w-fit rounded-xl border border-line object-contain"
        />
      )}
      <DetailList
        columns={3}
        items={[
          { label: 'Tipo', value: equipment.typeDescription },
          { label: 'Tamanho', value: equipment.size },
          { label: 'Condição', value: equipment.conditionDescription },
          { label: 'Ano de fabricação', value: equipment.manufactureYear },
          { label: 'Última manutenção', value: formatDate(equipment.lastMaintenanceDate) },
          { label: 'Empréstimos desde a manutenção', value: equipment.loanCyclesSinceMaintenance },
          ...(equipment.specifications ?? []).map((s) => ({ label: s.name, value: s.value })),
          { label: 'Observações', value: equipment.notes, wide: true },
          ...(equipment.status === 'BAIXADO'
            ? [
                {
                  label: 'Baixa',
                  value: `${equipment.writeOffReason ? WRITE_OFF_REASON_LABEL[equipment.writeOffReason] : ''} em ${formatDate(equipment.writeOffDate)} por ${equipment.writeOffBy ?? ''}${equipment.writeOffNotes ? ` — ${equipment.writeOffNotes}` : ''}`,
                  wide: true,
                },
              ]
            : []),
        ]}
      />
      {scan?.currentLoanId && (
        <Alert
          tone={equipment.status === 'EMPRESTADO' ? 'info' : 'warning'}
          title="Empréstimo em aberto"
        >
          Com{' '}
          {scan.currentBeneficiaryId ? (
            <Link
              to={`/beneficiarios/${scan.currentBeneficiaryId}`}
              className="font-semibold underline"
            >
              {scan.currentBeneficiaryName}
            </Link>
          ) : (
            scan.currentBeneficiaryName
          )}{' '}
          · devolução prevista {formatDate(scan.expectedReturnDate)}
        </Alert>
      )}
      {equipment.status === 'RESERVADO' && scan?.reservedForBeneficiaryName && (
        <Alert tone="info" title="Reservado pela fila de espera">
          Reservado para {scan.reservedForBeneficiaryName}. Só ele pode retirar o item até a reserva
          expirar.
        </Alert>
      )}
    </Card>
  );
}

// RF03 (cadastro), RF04 (operações a partir da leitura), RF05/RF07 (empréstimo) e RF08 (manutenção).
export function EquipmentDetailPage() {
  const { patrimonio = '' } = useParams();
  const navigate = useNavigate();
  const { isStaff } = usePermissions();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  // Admin/Operador usam a leitura (situação + operações possíveis); Consulta só vê o cadastro.
  const scanQuery = useQuery({
    queryKey: ['equipment', 'scan', patrimonio],
    queryFn: () => equipmentService.scan(patrimonio),
    enabled: isStaff,
  });
  const plainQuery = useQuery({
    queryKey: ['equipment', 'patrimony', patrimonio],
    queryFn: () => equipmentService.getByPatrimony(patrimonio),
    enabled: !isStaff,
  });
  const query = isStaff ? scanQuery : plainQuery;
  const scan = scanQuery.data ?? null;
  const equipment = scan?.equipment ?? plainQuery.data ?? null;

  // código lido como "1" ou em minúsculas: troca o endereço pelo patrimônio oficial
  useEffect(() => {
    if (equipment && equipment.patrimonyNumber !== patrimonio) {
      navigate(`/estoque/${encodeURIComponent(equipment.patrimonyNumber)}`, { replace: true });
    }
  }, [equipment, patrimonio, navigate]);

  return (
    <>
      <PageHeader
        title={`Equipamento ${patrimonio}`}
        description={
          equipment
            ? `${equipment.typeDescription}${equipment.size ? ` · tamanho ${equipment.size}` : ''}`
            : undefined
        }
        back={{ to: '/estoque', label: 'Voltar ao estoque' }}
        actions={scan && <Actions scan={scan} onOpen={setDialog} />}
      />
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {equipment && (
        <div className="flex flex-col gap-6">
          <EquipmentInfo equipment={equipment} scan={scan} />
          {isStaff && <History equipmentId={equipment.id} />}
        </div>
      )}

      {equipment && dialog?.kind === 'edit' && <EditDialog equipment={equipment} onClose={close} />}
      {equipment && (
        <QrLabelDialog equipment={equipment} open={dialog?.kind === 'qr'} onClose={close} />
      )}
      {equipment && dialog?.kind === 'writeOff' && (
        <WriteOffDialog equipment={equipment} onClose={close} />
      )}
      {equipment && dialog?.kind === 'openMaintenance' && (
        <OpenMaintenanceDialog equipment={equipment} onClose={close} />
      )}
      {equipment && dialog?.kind === 'newLoan' && (
        <NewLoanDialog
          initialEquipment={equipment}
          initialBeneficiary={
            equipment.status === 'RESERVADO' && scan?.reservedForBeneficiaryId
              ? {
                  id: scan.reservedForBeneficiaryId,
                  fullName: scan.reservedForBeneficiaryName ?? 'Beneficiário da reserva',
                  maskedCpf: null,
                }
              : null
          }
          onClose={close}
          onCreated={() => setDialog({ kind: 'loan' })}
        />
      )}
      {dialog?.kind === 'loan' && scan?.currentLoanId && (
        <LoanDetailDialog loanId={scan.currentLoanId} onClose={close} />
      )}
      {dialog?.kind === 'maintenance' && scan?.openMaintenanceId && (
        <MaintenanceDetailDialog maintenanceId={scan.openMaintenanceId} onClose={close} />
      )}
    </>
  );
}
