import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SelectField,
  StatusBadge,
  Table,
  Tabs,
  Td,
  TextField,
  Th,
  Tr,
} from '@/components/ui';
import { DueInfo, LoanDetailDialog } from '@/features/loans/LoanDetailDialog';
import { NewLoanDialog } from '@/features/loans/NewLoanDialog';
import { OrdersPanel } from '@/features/loans/OrdersPanel';
import { formatDate } from '@/lib/format';
import { loanService, orderService } from '@/services/loan.service';
import type { EquipmentType, LoanResponse, LoanStatus } from '@/types/api';
import { EQUIPMENT_TYPES, EQUIPMENT_TYPE_LABEL } from '@/types/api';

type QuickFilter = 'abertos' | 'atrasados' | 'pendentes' | 'devolvidos' | 'todos';

const QUICK: Record<QuickFilter, { label: string; statuses: LoanStatus[] | null }> = {
  abertos: { label: 'Em aberto', statuses: ['PENDENTE_ASSINATURA', 'ATIVO', 'ATRASADO'] },
  atrasados: { label: 'Atrasados', statuses: ['ATRASADO'] },
  pendentes: { label: 'Pendentes de assinatura', statuses: ['PENDENTE_ASSINATURA'] },
  devolvidos: { label: 'Devolvidos', statuses: ['DEVOLVIDO'] },
  todos: { label: 'Todos', statuses: null },
};

function LoansTable({ loans, onOpen }: { loans: LoanResponse[]; onOpen(id: number): void }) {
  return (
    <Table caption="Empréstimos" minWidth={820}>
      <thead>
        <tr>
          <Th>Nº</Th>
          <Th>Beneficiário</Th>
          <Th>Equipamento</Th>
          <Th>Retirada</Th>
          <Th>Devolução prevista</Th>
          <Th>Situação</Th>
          <Th>
            <span className="sr-only">Ações</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {loans.map((loan) => (
          <Tr key={loan.id}>
            <Td className="tabular-nums text-muted-fg">{loan.id}</Td>
            <Td className="font-semibold">{loan.beneficiaryName}</Td>
            <Td>
              {loan.patrimonyNumber && (
                <Link
                  to={`/estoque/${encodeURIComponent(loan.patrimonyNumber)}`}
                  className="text-primary hover:underline"
                >
                  {loan.patrimonyNumber}
                </Link>
              )}
              <span className="block text-xs text-muted-fg">{loan.equipmentTypeDescription}</span>
            </Td>
            <Td className="tabular-nums">{formatDate(loan.loanDate)}</Td>
            <Td className="tabular-nums">{formatDate(loan.expectedReturnDate)}</Td>
            <Td>
              <div className="flex flex-col items-start gap-1">
                <StatusBadge kind="loan" status={loan.status} />
                <DueInfo loan={loan} />
              </div>
            </Td>
            <Td className="text-right">
              <Button size="sm" variant="secondary" onClick={() => onOpen(loan.id)}>
                Abrir
              </Button>
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

// RF05 (retirada, renovação, devolução), RF07 (termo) e RF10 (histórico de todas as transações).
export function LoansPage() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<'emprestimos' | 'solicitacoes'>(
    params.get('aba') === 'solicitacoes' ? 'solicitacoes' : 'emprestimos',
  );
  const [quick, setQuick] = useState<QuickFilter>('abertos');
  const [type, setType] = useState<EquipmentType | ''>('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const openLoanId = Number(params.get('emprestimo')) || null;

  const openLoan = (id: number | null) => {
    const next = new URLSearchParams(params);
    if (id === null) next.delete('emprestimo');
    else next.set('emprestimo', String(id));
    setParams(next, { replace: true });
  };

  const statuses = QUICK[quick].statuses;
  const loans = useQuery({
    queryKey: ['loans', 'list', { quick, type, start, end }],
    queryFn: () =>
      loanService.list({
        status: statuses?.length === 1 ? statuses[0] : undefined,
        type: type || undefined,
        start: start || undefined,
        end: end || undefined,
      }),
  });
  const pendingOrders = useQuery({
    queryKey: ['orders', { status: 'PENDENTE_ANALISE' }],
    queryFn: () => orderService.list({ status: 'PENDENTE_ANALISE' }),
  });

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (loans.data ?? [])
      .filter((l) => !statuses || statuses.includes(l.status))
      .filter(
        (l) =>
          !term ||
          (l.beneficiaryName ?? '').toLowerCase().includes(term) ||
          (l.patrimonyNumber ?? '').toLowerCase().includes(term),
      );
  }, [loans.data, statuses, search]);

  return (
    <>
      <PageHeader
        title="Empréstimos"
        description="Retiradas, renovações, devoluções e o histórico completo de cada transação."
        actions={
          <Button onClick={() => setCreating(true)} iconLeft={<Plus className="size-4" />}>
            Novo empréstimo
          </Button>
        }
      />

      <Tabs
        label="Seções de empréstimos"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'emprestimos', label: 'Empréstimos' },
          { value: 'solicitacoes', label: 'Solicitações', count: pendingOrders.data?.length },
        ]}
      />

      {tab === 'solicitacoes' ? (
        <OrdersPanel onLoanCreated={(id) => openLoan(id)} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtro rápido">
            {(Object.keys(QUICK) as QuickFilter[]).map((key) => (
              <Button
                key={key}
                size="sm"
                variant={quick === key ? 'primary' : 'secondary'}
                aria-pressed={quick === key}
                onClick={() => setQuick(key)}
              >
                {QUICK[key].label}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <TextField
              label="Buscar"
              placeholder="Beneficiário ou patrimônio"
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
            <TextField
              label="Retirada de"
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
            <TextField
              label="até"
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>

          {loans.isPending && <LoadingState />}
          {loans.isError && <ErrorState error={loans.error} onRetry={() => void loans.refetch()} />}
          {loans.data && visible.length === 0 && (
            <EmptyState
              title="Nenhum empréstimo encontrado"
              description="Ajuste os filtros acima."
            />
          )}
          {visible.length > 0 && <LoansTable loans={visible} onOpen={openLoan} />}
        </div>
      )}

      {creating && (
        <NewLoanDialog
          onClose={() => setCreating(false)}
          onCreated={(loan) => {
            setCreating(false);
            openLoan(loan.id);
          }}
        />
      )}
      {openLoanId !== null && (
        <LoanDetailDialog loanId={openLoanId} onClose={() => openLoan(null)} />
      )}
    </>
  );
}
