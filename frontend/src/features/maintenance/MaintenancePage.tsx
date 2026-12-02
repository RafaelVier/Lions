import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Wrench } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
  Table,
  Tabs,
  Td,
  Th,
  Tr,
} from '@/components/ui';
import { MaintenanceDetailDialog } from '@/features/maintenance/MaintenanceDetailDialog';
import { OpenMaintenanceDialog } from '@/features/maintenance/OpenMaintenanceDialog';
import { MaintenanceStatusBadge } from '@/features/shared/badges';
import { formatCurrency, formatDate } from '@/lib/format';
import { equipmentService } from '@/services/equipment.service';
import { maintenanceService } from '@/services/maintenance.service';
import type { MaintenanceResponse, MaintenanceStatus } from '@/types/api';
import { EQUIPMENT_TYPE_LABEL } from '@/types/api';

type Tab = 'andamento' | 'concluidas' | 'preventivas';

function MaintenanceTable({
  items,
  onOpen,
}: {
  items: MaintenanceResponse[];
  onOpen(id: number): void;
}) {
  return (
    <Table caption="Manutenções" minWidth={820}>
      <thead>
        <tr>
          <Th>Nº</Th>
          <Th>Equipamento</Th>
          <Th>Tipo</Th>
          <Th>Entrada</Th>
          <Th>Responsável</Th>
          <Th className="text-right">Custo</Th>
          <Th>Situação</Th>
          <Th>
            <span className="sr-only">Ações</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {items.map((m) => (
          <Tr key={m.id}>
            <Td className="tabular-nums text-muted-fg">{m.id}</Td>
            <Td>
              {m.patrimonyNumber && (
                <Link
                  to={`/estoque/${encodeURIComponent(m.patrimonyNumber)}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {m.patrimonyNumber}
                </Link>
              )}
              <span className="block text-xs text-muted-fg">{m.equipmentTypeDescription}</span>
            </Td>
            <Td>{m.typeDescription}</Td>
            <Td className="tabular-nums">
              {formatDate(m.entryDate)}
              {m.exitDate && (
                <span className="block text-xs text-muted-fg">saída {formatDate(m.exitDate)}</span>
              )}
            </Td>
            <Td>{m.technicalResponsible ?? <span className="text-warning-fg">A definir</span>}</Td>
            <Td className="text-right tabular-nums">{formatCurrency(m.totalCost)}</Td>
            <Td>
              <MaintenanceStatusBadge status={m.status} />
            </Td>
            <Td className="text-right">
              <Button size="sm" variant="secondary" onClick={() => onOpen(m.id)}>
                Abrir
              </Button>
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

function PreventivePanel({ onStart }: { onStart(equipmentId: number): void }) {
  const due = useQuery({
    queryKey: ['maintenances', 'preventive'],
    queryFn: maintenanceService.preventiveDue,
  });
  const equipment = useQuery({
    queryKey: ['equipment', 'list', {}],
    queryFn: () => equipmentService.list(),
  });
  if (due.isPending) return <LoadingState />;
  if (due.isError) return <ErrorState error={due.error} onRetry={() => void due.refetch()} />;
  if (due.data.length === 0) {
    return (
      <EmptyState
        title="Nenhuma revisão preventiva pendente"
        description="A revisão é pedida a cada 12 meses ou 10 empréstimos (RN39)."
      />
    );
  }
  return (
    <Table caption="Revisões preventivas pendentes" minWidth={720}>
      <thead>
        <tr>
          <Th>Equipamento</Th>
          <Th>Última manutenção</Th>
          <Th>Ciclos</Th>
          <Th>Motivo</Th>
          <Th>
            <span className="sr-only">Ações</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {due.data.map((item) => {
          const status = equipment.data?.find((e) => e.id === item.equipmentId)?.status;
          return (
            <Tr key={item.equipmentId}>
              <Td>
                <Link
                  to={`/estoque/${encodeURIComponent(item.patrimonyNumber)}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {item.patrimonyNumber}
                </Link>
                <span className="block text-xs text-muted-fg">
                  {EQUIPMENT_TYPE_LABEL[item.type]}
                </span>
              </Td>
              <Td className="tabular-nums">{formatDate(item.lastMaintenanceDate) || 'Nunca'}</Td>
              <Td className="tabular-nums">{item.loanCycles}</Td>
              <Td className="text-sm">{item.reason}</Td>
              <Td className="text-right">
                {status === 'DISPONIVEL' ? (
                  <Button size="sm" variant="secondary" onClick={() => onStart(item.equipmentId)}>
                    Abrir preventiva
                  </Button>
                ) : status ? (
                  <StatusBadge kind="equipment" status={status} />
                ) : null}
              </Td>
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );
}

const STATUS_BY_TAB: Record<Exclude<Tab, 'preventivas'>, MaintenanceStatus[]> = {
  andamento: ['EM_ANDAMENTO'],
  concluidas: ['CONCLUIDA_APTO', 'CONCLUIDA_INSERVIVEL'],
};

// RF08: entradas e saídas da manutenção, com defeitos, custos, peças e responsáveis.
export function MaintenancePage() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>('andamento');
  const [opening, setOpening] = useState<{
    equipmentId: number | null;
    preventive: boolean;
  } | null>(null);
  const openId = Number(params.get('manutencao')) || null;
  const setOpenId = (id: number | null) => {
    const next = new URLSearchParams(params);
    if (id === null) next.delete('manutencao');
    else next.set('manutencao', String(id));
    setParams(next, { replace: true });
  };

  const list = useQuery({
    queryKey: ['maintenances', 'list'],
    queryFn: () => maintenanceService.list(),
  });
  const items =
    tab === 'preventivas'
      ? []
      : (list.data ?? []).filter((m) => STATUS_BY_TAB[tab].includes(m.status));
  const openCount = list.data?.filter((m) => m.status === 'EM_ANDAMENTO').length;
  const total = items.reduce((sum, m) => sum + m.totalCost, 0);

  return (
    <>
      <PageHeader
        title="Manutenções"
        description="Registro e histórico de manutenções: defeitos, custos, peças trocadas e responsáveis técnicos."
        actions={
          <Button
            onClick={() => setOpening({ equipmentId: null, preventive: false })}
            iconLeft={<Plus className="size-4" />}
          >
            Abrir manutenção
          </Button>
        }
      />
      <Tabs
        label="Situação das manutenções"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'andamento', label: 'Em andamento', count: openCount },
          { value: 'concluidas', label: 'Concluídas' },
          { value: 'preventivas', label: 'Preventivas pendentes' },
        ]}
      />
      {tab === 'preventivas' ? (
        <PreventivePanel onStart={(equipmentId) => setOpening({ equipmentId, preventive: true })} />
      ) : (
        <>
          {list.isPending && <LoadingState />}
          {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
          {list.data && items.length === 0 && (
            <EmptyState
              icon={<Wrench className="size-8" />}
              title="Nenhuma manutenção nesta situação"
            />
          )}
          {items.length > 0 && (
            <div className="flex flex-col gap-2">
              <MaintenanceTable items={items} onOpen={setOpenId} />
              <p className="text-right text-sm text-muted-fg">
                Custo total desta lista:{' '}
                <span className="font-semibold text-ink">{formatCurrency(total)}</span>
              </p>
            </div>
          )}
        </>
      )}
      {opening && (
        <OpenMaintenanceDialog
          equipmentId={opening.equipmentId}
          defaultType={opening.preventive ? 'PREVENTIVA' : 'CORRETIVA'}
          onClose={() => setOpening(null)}
          onOpened={(m) => {
            setTab('andamento');
            setOpenId(m.id);
          }}
        />
      )}
      {openId !== null && (
        <MaintenanceDetailDialog maintenanceId={openId} onClose={() => setOpenId(null)} />
      )}
    </>
  );
}
