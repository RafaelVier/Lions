import { useQuery } from '@tanstack/react-query';
import { SelectField } from '@/components/ui';
import { equipmentLabel } from '@/lib/format';
import { equipmentService } from '@/services/equipment.service';
import type { EquipmentType } from '@/types/api';

// Itens que podem ser entregues (RN17): disponíveis ou reservados para o próprio beneficiário.
export function EquipmentPicker({
  value,
  onChange,
  type,
  beneficiaryId,
  label = 'Equipamento',
  error,
  onlyAvailable = false,
}: {
  value: number | null;
  onChange(id: number | null): void;
  type?: EquipmentType | null;
  beneficiaryId?: number | null;
  label?: string;
  error?: string;
  onlyAvailable?: boolean;
}) {
  const query = useQuery({
    queryKey: ['equipment', 'list', { type: type ?? null }],
    queryFn: () => equipmentService.list(type ? { type } : {}),
  });

  const options = (query.data ?? []).filter(
    (e) =>
      e.status === 'DISPONIVEL' ||
      (!onlyAvailable &&
        e.status === 'RESERVADO' &&
        beneficiaryId != null &&
        e.reservedForBeneficiaryId === beneficiaryId),
  );

  const hint = query.isPending
    ? 'Carregando equipamentos…'
    : options.length === 0
      ? onlyAvailable
        ? 'Nenhum item disponível.'
        : 'Nenhum item disponível deste tipo: inclua o beneficiário na fila de espera.'
      : undefined;

  return (
    <SelectField
      label={label}
      value={value === null ? '' : String(value)}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      placeholder="Selecione o equipamento"
      options={options.map((e) => ({
        value: String(e.id),
        label:
          e.status === 'RESERVADO'
            ? `${equipmentLabel(e)} (reservado para ele)`
            : equipmentLabel(e),
      }))}
      hint={hint}
      error={error}
      disabled={query.isPending}
    />
  );
}
