import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, Pencil, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Badge,
  Button,
  DetailList,
  ErrorState,
  LoadingState,
  Modal,
  SelectField,
  Table,
  Td,
  TextAreaField,
  TextField,
  Th,
  Tr,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { MaintenanceStatusBadge } from '@/features/shared/badges';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { maintenanceService } from '@/services/maintenance.service';
import type { CostType, MaintenanceResponse, MaintenanceVerdict } from '@/types/api';
import { COST_TYPE_LABEL, MAINTENANCE_VERDICT_LABEL } from '@/types/api';

// "1.234,56" ou "1234.56" → 1234.56; NaN se não for número.
function parseAmount(text: string): number {
  const normalized = text
    .trim()
    .replace(/\s/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  return normalized === '' ? NaN : Number(normalized);
}

// RN38 (custo comum) e RN41 (ajuste do Admin, pode ser negativo).
function CostForm({
  maintenance,
  adjustment,
  onDone,
}: {
  maintenance: MaintenanceResponse;
  adjustment: boolean;
  onDone(): void;
}) {
  const [type, setType] = useState<CostType>('PECA');
  const [description, setDescription] = useState('');
  const [part, setPart] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const value = parseAmount(amount);
  const errors = {
    description: !description.trim() ? 'Descreva o custo.' : undefined,
    amount: Number.isNaN(value)
      ? 'Informe o valor.'
      : !adjustment && value < 0
        ? 'O valor não pode ser negativo.'
        : undefined,
    reason: adjustment && !reason.trim() ? 'Informe o motivo do ajuste.' : undefined,
  };
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      maintenanceService.addCost(maintenance.id, {
        type,
        description: description.trim(),
        partReplaced: type === 'PECA' ? part.trim() || null : null,
        amount: value,
        adjustment,
        adjustmentReason: adjustment ? reason.trim() : null,
      }),
    onSuccess: onDone,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!Object.values(errors).some(Boolean)) mutation.mutate();
  };
  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-xl border border-line p-4"
    >
      <h3 className="font-semibold text-ink">
        {adjustment ? 'Lançar ajuste (RN41)' : 'Lançar custo'}
      </h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          label="Tipo"
          value={type}
          onChange={(e) => setType(e.target.value as CostType)}
          options={(Object.keys(COST_TYPE_LABEL) as CostType[]).map((t) => ({
            value: t,
            label: COST_TYPE_LABEL[t],
          }))}
        />
        <TextField
          label="Descrição"
          value={description}
          maxLength={500}
          onChange={(e) => setDescription(e.target.value)}
          error={submitted ? errors.description : undefined}
        />
        <TextField
          label="Valor (R$)"
          inputMode="decimal"
          placeholder={adjustment ? 'ex: -20,00' : 'ex: 45,90'}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={submitted ? errors.amount : undefined}
        />
      </div>
      {type === 'PECA' && (
        <TextField
          label="Peça substituída"
          value={part}
          maxLength={150}
          onChange={(e) => setPart(e.target.value)}
        />
      )}
      {adjustment && (
        <TextAreaField
          label="Motivo do ajuste"
          rows={2}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
          error={submitted ? errors.reason : undefined}
        />
      )}
      {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={mutation.isPending}>
          Salvar
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function EditForm({ maintenance, onDone }: { maintenance: MaintenanceResponse; onDone(): void }) {
  const [defect, setDefect] = useState(maintenance.defectDescription);
  const [technician, setTechnician] = useState(maintenance.technicalResponsible ?? '');
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      maintenanceService.update(maintenance.id, {
        defectDescription: defect.trim() || null,
        technicalResponsible: technician.trim() || null,
      }),
    onSuccess: onDone,
  });
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
      className="flex flex-col gap-3 rounded-xl border border-line p-4"
    >
      <h3 className="font-semibold text-ink">Corrigir dados</h3>
      <TextAreaField
        label="Defeito"
        value={defect}
        maxLength={1000}
        onChange={(e) => setDefect(e.target.value)}
      />
      <TextField
        label="Responsável técnico"
        value={technician}
        maxLength={150}
        onChange={(e) => setTechnician(e.target.value)}
      />
      {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={mutation.isPending}>
          Salvar
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

// UC23: só o Admin encerra; APTO volta a disponível, INSERVÍVEL dá baixa no item.
function CloseForm({ maintenance, onDone }: { maintenance: MaintenanceResponse; onDone(): void }) {
  const [verdict, setVerdict] = useState<MaintenanceVerdict>('APTO');
  const [notes, setNotes] = useState('');
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      maintenanceService.close(maintenance.id, { verdict, notes: notes.trim() || null }),
    onSuccess: onDone,
  });
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
      className="flex flex-col gap-3 rounded-xl border border-line p-4"
    >
      <h3 className="font-semibold text-ink">Encerrar manutenção</h3>
      <SelectField
        label="Parecer"
        value={verdict}
        onChange={(e) => setVerdict(e.target.value as MaintenanceVerdict)}
        options={(Object.keys(MAINTENANCE_VERDICT_LABEL) as MaintenanceVerdict[]).map((v) => ({
          value: v,
          label: MAINTENANCE_VERDICT_LABEL[v],
        }))}
      />
      <Alert tone={verdict === 'APTO' ? 'info' : 'warning'}>
        {verdict === 'APTO'
          ? 'O equipamento volta a ficar disponível e é reservado para o primeiro da fila, se houver.'
          : 'O equipamento recebe baixa como inservível e sai do acervo.'}
      </Alert>
      <TextAreaField
        label="Observações"
        value={notes}
        maxLength={1000}
        onChange={(e) => setNotes(e.target.value)}
      />
      {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
      <div className="flex gap-2">
        <Button
          type="submit"
          size="sm"
          variant={verdict === 'APTO' ? 'primary' : 'danger'}
          loading={mutation.isPending}
        >
          Encerrar como {MAINTENANCE_VERDICT_LABEL[verdict].toLowerCase()}
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

type Panel = 'cost' | 'adjustment' | 'edit' | 'close' | null;

export function MaintenanceDetail({ maintenance }: { maintenance: MaintenanceResponse }) {
  const { isAdmin, isStaff } = usePermissions();
  const [panel, setPanel] = useState<Panel>(null);
  const open = maintenance.status === 'EM_ANDAMENTO';
  const done = () => setPanel(null);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <MaintenanceStatusBadge status={maintenance.status} />
        <Badge tone="primary" dot={false}>
          {maintenance.typeDescription}
        </Badge>
        {maintenance.originLoanId && <Badge tone="muted">Aberta na devolução</Badge>}
      </div>
      <DetailList
        items={[
          {
            label: 'Equipamento',
            value: maintenance.patrimonyNumber ? (
              <Link
                to={`/estoque/${encodeURIComponent(maintenance.patrimonyNumber)}`}
                className="font-semibold text-primary hover:underline"
              >
                {maintenance.patrimonyNumber} · {maintenance.equipmentTypeDescription}
              </Link>
            ) : null,
          },
          { label: 'Responsável técnico', value: maintenance.technicalResponsible ?? 'A definir' },
          { label: 'Entrada', value: formatDate(maintenance.entryDate) },
          { label: 'Saída', value: formatDate(maintenance.exitDate) },
          { label: 'Aberta por', value: maintenance.openedBy },
          { label: 'Encerrada por', value: maintenance.closedBy },
          { label: 'Defeito', value: maintenance.defectDescription, wide: true },
          { label: 'Parecer', value: maintenance.verdictNotes, wide: true },
        ]}
      />

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-ink">Custos e peças trocadas</h3>
          <p className="text-sm font-semibold tabular-nums text-ink">
            Total {formatCurrency(maintenance.totalCost)}
          </p>
        </div>
        {maintenance.costs.length === 0 ? (
          <p className="text-sm text-muted-fg">Nenhum custo lançado.</p>
        ) : (
          <Table caption="Custos da manutenção" minWidth={560}>
            <thead>
              <tr>
                <Th>Tipo</Th>
                <Th>Descrição</Th>
                <Th>Peça</Th>
                <Th className="text-right">Valor</Th>
                <Th>Lançado</Th>
              </tr>
            </thead>
            <tbody>
              {maintenance.costs.map((c) => (
                <Tr key={c.id}>
                  <Td>
                    {c.typeDescription}
                    {c.adjustment && (
                      <span className="block text-xs text-warning-fg">
                        Ajuste: {c.adjustmentReason}
                      </span>
                    )}
                  </Td>
                  <Td>{c.description}</Td>
                  <Td>{c.partReplaced ?? '—'}</Td>
                  <Td className="text-right tabular-nums">{formatCurrency(c.amount)}</Td>
                  <Td className="text-xs text-muted-fg">
                    {c.registeredBy} · {formatDateTime(c.registeredAt)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>

      {isStaff && panel === null && (
        <div className="flex flex-wrap gap-2">
          {open && (
            <Button
              size="sm"
              onClick={() => setPanel('cost')}
              iconLeft={<Plus className="size-4" />}
            >
              Lançar custo
            </Button>
          )}
          {open && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPanel('edit')}
              iconLeft={<Pencil className="size-4" />}
            >
              Corrigir dados
            </Button>
          )}
          {isAdmin && open && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPanel('close')}
              iconLeft={<CircleCheck className="size-4" />}
            >
              Encerrar
            </Button>
          )}
          {isAdmin && (
            <Button size="sm" variant="ghost" onClick={() => setPanel('adjustment')}>
              Lançar ajuste
            </Button>
          )}
        </div>
      )}
      {panel === 'cost' && <CostForm maintenance={maintenance} adjustment={false} onDone={done} />}
      {panel === 'adjustment' && <CostForm maintenance={maintenance} adjustment onDone={done} />}
      {panel === 'edit' && <EditForm maintenance={maintenance} onDone={done} />}
      {panel === 'close' && <CloseForm maintenance={maintenance} onDone={done} />}
      {!isAdmin && open && (
        <p className="text-xs text-muted-fg">
          O encerramento com parecer é feito pelo administrador.
        </p>
      )}
    </div>
  );
}

export function MaintenanceDetailDialog({
  maintenanceId,
  onClose,
}: {
  maintenanceId: number;
  onClose(): void;
}) {
  const query = useQuery({
    queryKey: ['maintenances', 'detail', maintenanceId],
    queryFn: () => maintenanceService.get(maintenanceId),
  });
  return (
    <Modal open title={`Manutenção nº ${maintenanceId}`} onClose={onClose} size="lg">
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && <MaintenanceDetail maintenance={query.data} />}
    </Modal>
  );
}
