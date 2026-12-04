import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SelectField,
  Table,
  Td,
  TextField,
  Th,
  Tr,
} from '@/components/ui';
import { BeneficiaryFormDialog } from '@/features/beneficiaries/BeneficiaryFormDialog';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { formatDate } from '@/lib/format';
import { beneficiaryService } from '@/services/beneficiary.service';

type ActiveFilter = 'ativos' | 'inativos' | 'todos';

// RF02: cadastro e consulta de beneficiários (CPF sempre mascarado na listagem — LGPD).
export function BeneficiariesPage() {
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const [active, setActive] = useState<ActiveFilter>('ativos');
  const [creating, setCreating] = useState(false);
  const search = useDebouncedValue(term.trim(), 300);
  const byDocument = /^[\d.\-\s]+$/.test(search);

  const query = useQuery({
    queryKey: ['beneficiaries', 'list', { search, active }],
    queryFn: () =>
      beneficiaryService.list({
        name: search && !byDocument ? search : undefined,
        document: search && byDocument ? search : undefined,
        active: active === 'todos' ? undefined : active === 'ativos',
      }),
  });

  return (
    <>
      <PageHeader
        title="Beneficiários"
        description="Pessoas atendidas pelo banco ortopédico e o histórico de cada uma."
        actions={
          <Button onClick={() => setCreating(true)} iconLeft={<Plus className="size-4" />}>
            Novo beneficiário
          </Button>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TextField
          label="Buscar"
          placeholder="Nome ou CPF"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          icon={<Search className="size-4" />}
        />
        <SelectField
          label="Situação"
          value={active}
          onChange={(e) => setActive(e.target.value as ActiveFilter)}
          options={[
            { value: 'ativos', label: 'Ativos' },
            { value: 'inativos', label: 'Inativos' },
            { value: 'todos', label: 'Todos' },
          ]}
        />
      </div>
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && (
        <EmptyState
          title="Nenhum beneficiário encontrado"
          description={
            search ? 'Confira o nome ou o CPF digitado.' : 'Cadastre o primeiro beneficiário.'
          }
        />
      )}
      {query.data && query.data.length > 0 && (
        <Table caption="Beneficiários" minWidth={720}>
          <thead>
            <tr>
              <Th>Nome</Th>
              <Th>CPF</Th>
              <Th>Telefone</Th>
              <Th>Cidade</Th>
              <Th>Situação</Th>
              <Th>Cadastro</Th>
            </tr>
          </thead>
          <tbody>
            {query.data.map((b) => (
              <Tr key={b.id}>
                <Td>
                  <Link
                    to={`/beneficiarios/${b.id}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {b.fullName}
                  </Link>
                </Td>
                <Td className="tabular-nums">{b.maskedCpf ?? '—'}</Td>
                <Td className="tabular-nums">{b.phone ?? '—'}</Td>
                <Td>{b.city ? `${b.city}/${b.state ?? ''}` : '—'}</Td>
                <Td>
                  {b.anonymized ? (
                    <Badge tone="muted">Anonimizado</Badge>
                  ) : b.active ? (
                    <Badge tone="success">Ativo</Badge>
                  ) : (
                    <Badge tone="muted">Inativo</Badge>
                  )}
                </Td>
                <Td className="tabular-nums">{formatDate(b.createdAt?.slice(0, 10))}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {creating && (
        <BeneficiaryFormDialog
          onClose={() => setCreating(false)}
          onSaved={(b) => {
            setCreating(false);
            navigate(`/beneficiarios/${b.id}`);
          }}
        />
      )}
    </>
  );
}
