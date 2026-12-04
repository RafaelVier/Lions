import { useQuery } from '@tanstack/react-query';
import { Bot, RotateCw } from 'lucide-react';
import { Link } from 'react-router';
import {
  Alert,
  Badge,
  Button,
  Card,
  ErrorState,
  LoadingState,
  Table,
  Td,
  Th,
  Tr,
} from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { allocationAssistantService } from '@/services/waitlist.service';
import { EQUIPMENT_TYPE_LABEL } from '@/types/api';

const SOURCE_LABEL: Record<string, string> = {
  RESERVA: 'Reserva',
  SOLICITACAO: 'Solicitação',
  FILA: 'Fila',
};

// RF13 (RN50/RN51): o assistente cruza fila, solicitações e itens livres e só SUGERE — quem decide é a equipe.
export function AllocationAssistant() {
  const query = useQuery({
    queryKey: ['assistant', 'allocation'],
    queryFn: allocationAssistantService.suggestions,
  });

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <Bot className="size-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-ink">Assistente de alocação</h2>
            <p className="text-sm text-muted-fg">
              Sugestões para casar itens livres com a fila e as solicitações.
              {query.data && ` Atualizado em ${formatDateTime(query.data.generatedAt)}.`}
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void query.refetch()}
          loading={query.isFetching}
          iconLeft={<RotateCw className="size-4" />}
        >
          Atualizar
        </Button>
      </div>
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && (
        <>
          {query.data.notice && <Alert tone="info">{query.data.notice}</Alert>}
          {query.data.suggestions.length === 0 ? (
            <p className="text-sm text-muted-fg">Nenhuma sugestão no momento.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {query.data.suggestions.map((s, index) => (
                <li
                  key={`${s.source}-${s.waitlistEntryId ?? ''}-${s.orderId ?? ''}-${index}`}
                  className="flex flex-col gap-1 rounded-lg border border-line px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="primary" dot={false}>
                      {SOURCE_LABEL[s.source ?? ''] ?? s.source}
                    </Badge>
                    <span className="text-sm font-semibold text-ink">
                      {s.equipmentTypeDescription}
                    </span>
                    {s.priority && <Badge tone="warning">Prioridade</Badge>}
                  </div>
                  <p className="text-sm text-ink">{s.reason}</p>
                  <div className="flex flex-wrap gap-3 text-xs">
                    {s.beneficiaryId && (
                      <Link
                        to={`/beneficiarios/${s.beneficiaryId}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {s.beneficiaryName}
                      </Link>
                    )}
                    {s.patrimonyNumber && (
                      <Link
                        to={`/estoque/${encodeURIComponent(s.patrimonyNumber)}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {s.patrimonyNumber}
                      </Link>
                    )}
                    {s.orderId && s.source === 'SOLICITACAO' && (
                      <Link
                        to="/emprestimos?aba=solicitacoes"
                        className="font-semibold text-primary hover:underline"
                      >
                        Ver solicitações
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {query.data.attention.length > 0 && (
            <Alert tone="warning" title="Pede atenção">
              <ul className="list-disc pl-4">
                {query.data.attention.map((a, index) => (
                  <li key={`${a.waitlistEntryId ?? index}`}>
                    {a.beneficiaryName} ({EQUIPMENT_TYPE_LABEL[a.equipmentType]}):{' '}
                    {a.reasons.join(' ')}
                  </li>
                ))}
              </ul>
            </Alert>
          )}
          <Table caption="Resumo por tipo de equipamento" minWidth={560}>
            <thead>
              <tr>
                <Th>Tipo</Th>
                <Th className="text-right">Disponíveis</Th>
                <Th className="text-right">Reservados</Th>
                <Th className="text-right">Aguardando</Th>
                <Th className="text-right">Solicitações</Th>
              </tr>
            </thead>
            <tbody>
              {query.data.summary.map((row) => (
                <Tr key={row.equipmentType}>
                  <Td className="font-semibold">{row.equipmentTypeDescription}</Td>
                  <Td className="text-right tabular-nums">{row.available}</Td>
                  <Td className="text-right tabular-nums">{row.reserved}</Td>
                  <Td className="text-right tabular-nums">{row.waiting}</Td>
                  <Td className="text-right tabular-nums">{row.pendingOrders}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </Card>
  );
}
