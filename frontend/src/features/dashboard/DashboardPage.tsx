import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardList, Gauge, Repeat, Sparkles, Wrench, X } from 'lucide-react';
import { Link } from 'react-router';
import {
  Card,
  ErrorState,
  LoadingState,
  PageHeader,
  SelectField,
  StatCard,
  Table,
  Td,
  TextField,
  Th,
  Tr,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
} from '@/lib/format';
import { dashboardService } from '@/services/dashboard.service';
import type { DashboardResponse, EquipmentType } from '@/types/api';
import { EQUIPMENT_TYPES, EQUIPMENT_TYPE_LABEL } from '@/types/api';

const ONBOARDING_KEY = 'lions.onboarding.dismissed';
// "tempo real" (RF15): o painel se atualiza sozinho a cada minuto
const REFRESH_MS = 60_000;

function readDismissed(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return false;
  }
}

function OnboardingBanner() {
  const [dismissed, setDismissed] = useState(readDismissed);
  if (dismissed) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // sem storage o aviso só some nesta tela
    }
    setDismissed(true);
  };
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
      <Sparkles aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
      <div className="flex-1 text-sm text-ink">
        <p className="font-semibold">Novo por aqui?</p>
        <p className="text-muted-fg">
          Veja os primeiros passos, tutoriais e perguntas frequentes na{' '}
          <Link to="/ajuda" className="font-semibold text-primary hover:underline">
            Ajuda
          </Link>
          .
        </p>
      </div>
      <button
        type="button"
        aria-label="Dispensar aviso de primeiros passos"
        onClick={dismiss}
        className="rounded-md p-1 text-muted-fg hover:bg-field hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

const SEGMENTS = [
  { key: 'available', label: 'Disponíveis', color: 'bg-success' },
  { key: 'reserved', label: 'Reservados', color: 'bg-info' },
  { key: 'loaned', label: 'Emprestados', color: 'bg-warning' },
  { key: 'inMaintenance', label: 'Em manutenção', color: 'bg-danger' },
] as const;

// Barra segmentada da situação do acervo ativo; a legenda traz rótulo e número (cor nunca sozinha).
function OccupancyBreakdown({ occupancy }: { occupancy: DashboardResponse['occupancy'] }) {
  const total = occupancy.activeEquipments;
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-lg font-bold text-ink">Situação do acervo</h2>
        <p className="text-sm text-muted-fg">
          {formatNumber(total)} itens ativos · {formatNumber(occupancy.writtenOff)} baixados
        </p>
      </div>
      {total > 0 && (
        <div
          className="flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-field"
          aria-hidden="true"
        >
          {SEGMENTS.map((s) => {
            const value = occupancy[s.key];
            if (value === 0) return null;
            return (
              <div
                key={s.key}
                className={cn('h-full first:rounded-l-full last:rounded-r-full', s.color)}
                style={{ width: `${(value / total) * 100}%` }}
                title={`${s.label}: ${value}`}
              />
            );
          })}
        </div>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SEGMENTS.map((s) => (
          <li key={s.key} className="flex items-start gap-2">
            <span
              aria-hidden="true"
              className={cn('mt-1 size-2.5 shrink-0 rounded-full', s.color)}
            />
            <div>
              <p className="text-xs text-muted-fg">{s.label}</p>
              <p className="text-lg font-bold tabular-nums text-ink">
                {formatNumber(occupancy[s.key])}
                <span className="ml-1 text-xs font-medium text-muted-fg">
                  {total > 0 ? formatPercent((occupancy[s.key] / total) * 100) : '—'}
                </span>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ByTypeTable({ rows }: { rows: DashboardResponse['byType'] }) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-bold text-ink">Por tipo de equipamento</h2>
      <Table caption="Indicadores por tipo de equipamento" minWidth={760}>
        <thead>
          <tr>
            <Th>Tipo</Th>
            <Th className="text-right">Ativos</Th>
            <Th className="text-right">Emprestados</Th>
            <Th>Ocupação</Th>
            <Th className="text-right">Atrasos</Th>
            <Th className="text-right">Na fila</Th>
            <Th className="text-right">Empréstimos</Th>
            <Th className="text-right">Manutenção</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Tr key={row.type}>
              <Td className="font-semibold">{row.description}</Td>
              <Td className="text-right tabular-nums">{row.activeEquipments}</Td>
              <Td className="text-right tabular-nums">{row.loaned}</Td>
              <Td>
                <div className="flex items-center gap-2">
                  <div
                    className="h-2 w-24 overflow-hidden rounded-full bg-field"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, row.occupancyRate)}%` }}
                    />
                  </div>
                  <span className="text-xs tabular-nums text-ink">
                    {formatPercent(row.occupancyRate)}
                  </span>
                </div>
              </Td>
              <Td
                className={cn(
                  'text-right tabular-nums',
                  row.overdueLoans > 0 && 'font-semibold text-danger',
                )}
              >
                {row.overdueLoans}
              </Td>
              <Td className="text-right tabular-nums">{row.waiting}</Td>
              <Td className="text-right tabular-nums">{row.loans}</Td>
              <Td className="text-right tabular-nums">{formatCurrency(row.maintenanceCost)}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </Card>
  );
}

function OverdueList({ data }: { data: DashboardResponse }) {
  if (data.personalDataHidden || data.overdueItems === null) {
    return (
      <Card>
        <h2 className="text-lg font-bold text-ink">Itens em atraso</h2>
        <p className="mt-2 text-sm text-muted-fg">
          {formatNumber(data.overdueLoans)} empréstimo(s) em atraso. Os dados pessoais ficam ocultos
          para o perfil Consulta (LGPD).
        </p>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-lg font-bold text-ink">Itens em atraso</h2>
        <Link to="/emprestimos" className="text-sm font-semibold text-primary hover:underline">
          Ver empréstimos
        </Link>
      </div>
      {data.overdueItems.length === 0 ? (
        <p className="text-sm text-muted-fg">Nenhum empréstimo em atraso.</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.overdueItems.map((item) => (
            <li
              key={item.loanId}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div className="min-w-0">
                <Link
                  to={`/emprestimos?emprestimo=${item.loanId}`}
                  className="font-semibold text-ink hover:text-primary hover:underline"
                >
                  {item.beneficiaryName ?? 'Beneficiário'}
                </Link>
                <p className="text-xs text-muted-fg">
                  {item.patrimonyNumber} · {EQUIPMENT_TYPE_LABEL[item.type]} · venceu em{' '}
                  {formatDate(item.expectedReturnDate)}
                </p>
              </div>
              <span className="rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger">
                {item.daysOverdue} dia{item.daysOverdue === 1 ? '' : 's'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// RF15: indicadores do acervo atualizados automaticamente.
export function DashboardPage() {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [type, setType] = useState<EquipmentType | ''>('');
  const query = useQuery({
    queryKey: ['dashboard', { start, end, type }],
    queryFn: () =>
      dashboardService.get({
        start: start || undefined,
        end: end || undefined,
        type: type || undefined,
      }),
    refetchInterval: REFRESH_MS,
  });
  const data = query.data;

  return (
    <>
      <PageHeader
        title="Painel de Controle do Acervo"
        description={
          data
            ? `Período de ${formatDate(data.start)} a ${formatDate(data.end)} · atualizado em ${formatDateTime(data.generatedAt)}`
            : 'Ocupação, atrasos, fila, custos de manutenção e volume de empréstimos.'
        }
      />
      <OnboardingBanner />
      <div
        className="mb-6 grid gap-3 sm:grid-cols-3 lg:max-w-3xl"
        role="group"
        aria-label="Filtros do painel"
      >
        <TextField
          label="De"
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        <TextField label="Até" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        <SelectField
          label="Tipo"
          value={type}
          placeholder="Todos"
          onChange={(e) => setType(e.target.value as EquipmentType | '')}
          options={EQUIPMENT_TYPES.map((t) => ({ value: t, label: EQUIPMENT_TYPE_LABEL[t] }))}
        />
      </div>

      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {data && (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Taxa de ocupação"
              value={formatPercent(data.occupancy.occupancyRate)}
              hint={`${formatNumber(data.occupancy.loaned)} de ${formatNumber(data.occupancy.activeEquipments)} itens emprestados`}
              icon={<Gauge className="size-5" />}
            />
            <StatCard
              label="Itens em atraso"
              value={formatNumber(data.overdueLoans)}
              hint={data.overdueLoans > 0 ? 'Empréstimos vencidos sem devolução' : 'Tudo em dia'}
              icon={<AlertTriangle className="size-5" />}
              tone={data.overdueLoans > 0 ? 'danger' : 'success'}
            />
            <StatCard
              label="Fila de espera"
              value={formatNumber(data.waitlist.waiting)}
              hint={`aguardando · ${formatNumber(data.waitlist.reserved)} com reserva`}
              icon={<ClipboardList className="size-5" />}
              tone="warning"
            />
            <StatCard
              label="Custos com manutenção"
              value={formatCurrency(data.maintenanceCost)}
              hint="lançados no período"
              icon={<Wrench className="size-5" />}
              tone="info"
            />
            <StatCard
              label="Empréstimos no período"
              value={formatNumber(data.loanVolume.loans)}
              hint={`${formatNumber(data.loanVolume.returns)} devoluções · ${formatNumber(data.loanVolume.openLoans)} em aberto · ${formatNumber(data.loanVolume.canceled)} cancelados`}
              icon={<Repeat className="size-5" />}
              tone="success"
            />
          </div>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <OccupancyBreakdown occupancy={data.occupancy} />
            <OverdueList data={data} />
          </div>
          <ByTypeTable rows={data.byType} />
        </div>
      )}
    </>
  );
}
