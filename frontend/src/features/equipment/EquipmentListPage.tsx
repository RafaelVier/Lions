import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PlusCircle, QrCode, Search } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SelectField,
  StatusBadge,
  Table,
  Td,
  TextField,
  Th,
  Tr,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { QrScannerDialog } from '@/features/equipment/QrScannerDialog';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { equipmentService } from '@/services/equipment.service';
import type { EquipmentCondition, EquipmentStatus, EquipmentType } from '@/types/api';
import {
  EQUIPMENT_CONDITIONS,
  EQUIPMENT_CONDITION_LABEL,
  EQUIPMENT_STATUSES,
  EQUIPMENT_STATUS_LABEL,
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_LABEL,
} from '@/types/api';

// RF03: acervo com filtros; RF04: leitura do QR Code abre o cadastro do item.
export function EquipmentListPage() {
  const { isStaff } = usePermissions();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('busca') ?? '');
  const [status, setStatus] = useState<EquipmentStatus | ''>('');
  const [type, setType] = useState<EquipmentType | ''>('');
  const [condition, setCondition] = useState<EquipmentCondition | ''>('');
  const [scanning, setScanning] = useState(false);

  const query = useQuery({
    queryKey: ['equipment', 'list', {}],
    queryFn: () => equipmentService.list(),
  });

  const counts = useMemo(() => {
    const result = Object.fromEntries(EQUIPMENT_STATUSES.map((s) => [s, 0])) as Record<
      EquipmentStatus,
      number
    >;
    for (const e of query.data ?? []) result[e.status] += 1;
    return result;
  }, [query.data]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (query.data ?? [])
      .filter((e) => !status || e.status === status)
      .filter((e) => !type || e.type === type)
      .filter((e) => !condition || e.condition === condition)
      .filter(
        (e) =>
          !term ||
          [e.patrimonyNumber, e.typeDescription, e.size, e.notes]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(term)),
      );
  }, [query.data, status, type, condition, search]);

  // estável: o leitor da câmera depende dela para não reiniciar a cada renderização
  const openCode = useCallback(
    (code: string) => {
      setScanning(false);
      navigate(`/estoque/${encodeURIComponent(code.trim().toUpperCase())}`);
    },
    [navigate],
  );

  return (
    <>
      <PageHeader
        title="Estoque"
        description="Todos os equipamentos do acervo e a situação de cada um."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setScanning(true)}
              iconLeft={<QrCode className="size-4" />}
            >
              Ler QR Code
            </Button>
            {isStaff && (
              <Link
                to="/estoque/novo"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <PlusCircle aria-hidden="true" className="size-4" />
                Novo item
              </Link>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por situação">
        {EQUIPMENT_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(status === s ? '' : s)}
            className={cn(
              'flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              status === s
                ? 'border-primary bg-primary/10'
                : 'border-line bg-surface hover:bg-field',
            )}
          >
            <span className="text-lg font-bold tabular-nums text-ink">{counts[s]}</span>
            <span className="text-xs font-semibold text-muted-fg">{EQUIPMENT_STATUS_LABEL[s]}</span>
          </button>
        ))}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TextField
          label="Buscar"
          placeholder="Patrimônio, tipo, observação…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          icon={<Search className="size-4" />}
        />
        <SelectField
          label="Tipo"
          value={type}
          placeholder="Todos"
          onChange={(e) => setType(e.target.value as EquipmentType | '')}
          options={EQUIPMENT_TYPES.map((t) => ({ value: t, label: EQUIPMENT_TYPE_LABEL[t] }))}
        />
        <SelectField
          label="Condição"
          value={condition}
          placeholder="Todas"
          onChange={(e) => setCondition(e.target.value as EquipmentCondition | '')}
          options={EQUIPMENT_CONDITIONS.map((c) => ({
            value: c,
            label: EQUIPMENT_CONDITION_LABEL[c],
          }))}
        />
        <SelectField
          label="Situação"
          value={status}
          placeholder="Todas"
          onChange={(e) => setStatus(e.target.value as EquipmentStatus | '')}
          options={EQUIPMENT_STATUSES.map((s) => ({ value: s, label: EQUIPMENT_STATUS_LABEL[s] }))}
        />
      </div>

      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && visible.length === 0 && (
        <EmptyState
          title="Nenhum equipamento encontrado"
          description="Ajuste a busca ou os filtros."
        />
      )}
      {visible.length > 0 && (
        <Table caption="Equipamentos do acervo" minWidth={760}>
          <thead>
            <tr>
              <Th>Patrimônio</Th>
              <Th>Tipo</Th>
              <Th>Tamanho</Th>
              <Th>Condição</Th>
              <Th>Situação</Th>
              <Th>Última manutenção</Th>
              <Th className="text-right">Ciclos</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e) => (
              <Tr key={e.id}>
                <Td>
                  <Link
                    to={`/estoque/${encodeURIComponent(e.patrimonyNumber)}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {e.patrimonyNumber}
                  </Link>
                  {e.notes && (
                    <span className="block max-w-56 truncate text-xs text-muted-fg">{e.notes}</span>
                  )}
                </Td>
                <Td>{e.typeDescription}</Td>
                <Td>{e.size ?? '—'}</Td>
                <Td>{e.conditionDescription ?? '—'}</Td>
                <Td>
                  <StatusBadge kind="equipment" status={e.status} />
                </Td>
                <Td className="tabular-nums">{formatDate(e.lastMaintenanceDate) || '—'}</Td>
                <Td className="text-right tabular-nums">{e.loanCyclesSinceMaintenance}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {query.data && (
        <p className="mt-2 text-right text-xs text-muted-fg">
          {visible.length} de {query.data.length} equipamento(s)
        </p>
      )}

      {scanning && <QrScannerDialog onClose={() => setScanning(false)} onDetected={openCode} />}
    </>
  );
}
