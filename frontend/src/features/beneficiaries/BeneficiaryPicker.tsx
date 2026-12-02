import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, UserRound } from 'lucide-react';
import { Alert, Button, Spinner, TextField } from '@/components/ui';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { beneficiaryService } from '@/services/beneficiary.service';
import type { BeneficiarySummaryResponse } from '@/types/api';

export type PickedBeneficiary = Pick<BeneficiarySummaryResponse, 'id' | 'fullName' | 'maskedCpf'>;

// Busca por nome ou CPF entre os ativos e já mostra se o beneficiário está bloqueado (RN20).
export function BeneficiaryPicker({
  value,
  onChange,
  label = 'Beneficiário',
  error,
  disabled = false,
}: {
  value: PickedBeneficiary | null;
  onChange(value: PickedBeneficiary | null): void;
  label?: string;
  error?: string;
  disabled?: boolean;
}) {
  const [term, setTerm] = useState('');
  const search = useDebouncedValue(term.trim(), 300);
  const byDocument = /^[\d.\-\s]+$/.test(search);

  const results = useQuery({
    queryKey: ['beneficiaries', 'search', search],
    queryFn: () =>
      beneficiaryService.list(
        byDocument ? { document: search, active: true } : { name: search, active: true },
      ),
    enabled: value === null && search.length >= 2,
  });

  const restriction = useQuery({
    queryKey: ['beneficiaries', value?.id, 'restriction'],
    queryFn: () => beneficiaryService.restriction(value?.id ?? 0),
    enabled: value !== null,
  });

  if (value) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
        <div className="flex items-center gap-3 rounded-lg border border-line bg-field px-3 py-2.5">
          <UserRound aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{value.fullName}</p>
            <p className="text-xs text-muted-fg">CPF {value.maskedCpf ?? '—'}</p>
          </div>
          {!disabled && (
            <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
              Trocar
            </Button>
          )}
        </div>
        {restriction.isPending && <Spinner label="Verificando a situação do beneficiário" />}
        {restriction.data?.blocked && (
          <Alert tone="warning" title="Beneficiário bloqueado para novos empréstimos">
            <ul className="list-disc pl-4">
              {restriction.data.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </Alert>
        )}
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <TextField
        label={label}
        placeholder="Digite o nome ou o CPF"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        icon={<Search className="size-4" />}
        error={error}
        disabled={disabled}
        autoComplete="off"
      />
      {search.length >= 2 && (
        <div aria-live="polite" className="rounded-lg border border-line">
          {results.isPending && <p className="px-3 py-2 text-sm text-muted-fg">Buscando…</p>}
          {results.isError && (
            <p className="px-3 py-2 text-sm text-danger">
              Não foi possível buscar os beneficiários.
            </p>
          )}
          {results.data?.length === 0 && (
            <p className="px-3 py-2 text-sm text-muted-fg">
              Nenhum beneficiário ativo encontrado. Cadastre-o em Beneficiários.
            </p>
          )}
          {results.data && results.data.length > 0 && (
            <ul className="max-h-56 divide-y divide-line overflow-y-auto">
              {results.data.slice(0, 20).map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ id: b.id, fullName: b.fullName, maskedCpf: b.maskedCpf });
                      setTerm('');
                    }}
                    className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-field focus-visible:bg-field focus-visible:outline-none"
                  >
                    <span className="text-sm font-semibold text-ink">{b.fullName}</span>
                    <span className="text-xs text-muted-fg">
                      CPF {b.maskedCpf ?? '—'} · {b.city ?? ''}
                      {b.state ? `/${b.state}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
