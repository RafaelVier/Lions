import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SelectField,
  Table,
  Tabs,
  Td,
  TextField,
  Th,
  Tr,
} from '@/components/ui';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { formatDateTime } from '@/lib/format';
import { settingsService } from '@/services/admin.service';
import { equipmentService } from '@/services/equipment.service';
import type { EquipmentTypeResponse, SystemParameterResponse } from '@/types/api';

type Tab = 'parametros' | 'tipos' | 'auditoria';

function ParameterRow({ parameter }: { parameter: SystemParameterResponse }) {
  const [value, setValue] = useState(parameter.value);
  const mutation = useRefreshingMutation({
    mutationFn: () => settingsService.updateParameter(parameter.key, value.trim()),
  });
  const invalid = !/^\d+$/.test(value.trim()) || Number(value) <= 0;
  return (
    <Tr>
      <Td>
        <p className="font-semibold text-ink">{parameter.description ?? parameter.key}</p>
        <code className="text-xs text-muted-fg">{parameter.key}</code>
        {mutation.isError && <p className="text-xs text-danger">{errorMessage(mutation.error)}</p>}
      </Td>
      <Td>
        <div className="w-28">
          <TextField
            label={`Valor de ${parameter.key}`}
            className="h-9"
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={invalid ? 'Inteiro positivo' : undefined}
          />
        </div>
      </Td>
      <Td className="tabular-nums">{parameter.defaultValue}</Td>
      <Td className="text-xs text-muted-fg">
        {parameter.customized ? <Badge tone="info">Alterado</Badge> : 'Padrão'}
        {parameter.updatedBy && (
          <span className="block">
            {parameter.updatedBy} · {formatDateTime(parameter.updatedAt)}
          </span>
        )}
      </Td>
      <Td className="text-right">
        <Button
          size="sm"
          variant="secondary"
          disabled={invalid || value.trim() === parameter.value}
          loading={mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          Salvar
        </Button>
      </Td>
    </Tr>
  );
}

function Parameters() {
  const query = useQuery({
    queryKey: ['settings', 'parameters'],
    queryFn: settingsService.parameters,
  });
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <Table caption="Parâmetros do sistema" minWidth={760}>
      <thead>
        <tr>
          <Th>Parâmetro</Th>
          <Th>Valor</Th>
          <Th>Padrão</Th>
          <Th>Situação</Th>
          <Th>
            <span className="sr-only">Ações</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {query.data.map((p) => (
          <ParameterRow key={`${p.key}-${p.value}`} parameter={p} />
        ))}
      </tbody>
    </Table>
  );
}

function TypeRow({ type }: { type: EquipmentTypeResponse }) {
  const [description, setDescription] = useState(type.description);
  const [days, setDays] = useState(type.loanDays === null ? '' : String(type.loanDays));
  const invalid = days !== '' && (!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 3650);
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      equipmentService.updateType(type.code, {
        description: description.trim(),
        loanDays: days === '' ? null : Number(days),
      }),
  });
  return (
    <Tr>
      <Td>
        <div className="max-w-xs">
          <TextField
            label={`Descrição de ${type.code}`}
            className="h-9"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        {mutation.isError && <p className="text-xs text-danger">{errorMessage(mutation.error)}</p>}
      </Td>
      <Td>
        <div className="w-32">
          <TextField
            label={`Prazo em dias de ${type.code}`}
            className="h-9"
            inputMode="numeric"
            placeholder="padrão"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            error={invalid ? '1 a 3650' : undefined}
          />
        </div>
      </Td>
      <Td className="tabular-nums">{type.effectiveLoanDays} dias</Td>
      <Td className="text-xs text-muted-fg">
        {type.updatedBy ? `${type.updatedBy} · ${formatDateTime(type.updatedAt)}` : '—'}
      </Td>
      <Td className="text-right">
        <Button
          size="sm"
          variant="secondary"
          disabled={invalid || !description.trim()}
          loading={mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          Salvar
        </Button>
      </Td>
    </Tr>
  );
}

function EquipmentTypes() {
  const query = useQuery({ queryKey: ['equipment', 'types'], queryFn: equipmentService.types });
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <div className="flex flex-col gap-3">
      <Alert tone="info">
        Prazo em branco usa o prazo padrão do sistema (RN18). Vale para os próximos empréstimos e
        renovações.
      </Alert>
      <Table caption="Tipos de equipamento e prazos" minWidth={760}>
        <thead>
          <tr>
            <Th>Tipo</Th>
            <Th>Prazo próprio</Th>
            <Th>Prazo em uso</Th>
            <Th>Última alteração</Th>
            <Th>
              <span className="sr-only">Ações</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {query.data.map((t) => (
            <TypeRow key={`${t.code}-${t.updatedAt ?? ''}`} type={t} />
          ))}
        </tbody>
      </Table>
    </div>
  );
}

const ENTITIES = [
  'Loan',
  'Equipment',
  'Beneficiary',
  'WaitlistEntry',
  'Maintenance',
  'LoanOrder',
  'Occurrence',
  'User',
  'Report',
  'SystemParameter',
];

// RF10/RN58: trilha de auditoria de todas as alterações (automáticas marcadas com a regra).
function Audit() {
  const [entity, setEntity] = useState('');
  const [entityId, setEntityId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const query = useQuery({
    queryKey: ['settings', 'audit', { entity, entityId, start, end }],
    queryFn: () =>
      settingsService.audit({
        entity: entity || undefined,
        entityId: entityId.trim() || undefined,
        start: start || undefined,
        end: end || undefined,
      }),
  });
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          label="Entidade"
          value={entity}
          placeholder="Todas"
          onChange={(e) => setEntity(e.target.value)}
          options={ENTITIES.map((e) => ({ value: e, label: e }))}
        />
        <TextField label="Código" value={entityId} onChange={(e) => setEntityId(e.target.value)} />
        <TextField
          label="De"
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        <TextField label="Até" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && <EmptyState title="Nenhum registro de auditoria" />}
      {query.data && query.data.length > 0 && (
        <Table caption="Registros de auditoria" minWidth={900}>
          <thead>
            <tr>
              <Th>Data</Th>
              <Th>Usuário</Th>
              <Th>Ação</Th>
              <Th>Registro</Th>
              <Th>Detalhes</Th>
            </tr>
          </thead>
          <tbody>
            {query.data.map((a) => (
              <Tr key={a.id}>
                <Td className="whitespace-nowrap tabular-nums text-xs">
                  {formatDateTime(a.occurredAt)}
                </Td>
                <Td>
                  {a.username}
                  {a.automatic && (
                    <Badge tone="muted" className="ml-1">
                      automática
                    </Badge>
                  )}
                </Td>
                <Td>
                  {a.actionDescription}
                  {a.originRule && (
                    <span className="block text-xs text-muted-fg">{a.originRule}</span>
                  )}
                </Td>
                <Td className="whitespace-nowrap">
                  {a.entityName}
                  {a.entityId ? ` #${a.entityId}` : ''}
                </Td>
                <Td className="max-w-md">
                  <code className="break-all text-xs text-muted-fg">
                    {a.details ? JSON.stringify(a.details) : ''}
                  </code>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}

// Administração: parâmetros (prazos e limites), prazo por tipo (RN18) e auditoria (RF10).
export function SettingsPage() {
  const [tab, setTab] = useState<Tab>('parametros');
  return (
    <>
      <PageHeader
        title="Configurações"
        description="Regras do sistema, prazos por tipo de equipamento e trilha de auditoria."
      />
      <Tabs
        label="Seções de configuração"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'parametros', label: 'Parâmetros' },
          { value: 'tipos', label: 'Prazos por tipo' },
          { value: 'auditoria', label: 'Auditoria' },
        ]}
      />
      {tab === 'parametros' && <Parameters />}
      {tab === 'tipos' && <EquipmentTypes />}
      {tab === 'auditoria' && <Audit />}
    </>
  );
}
