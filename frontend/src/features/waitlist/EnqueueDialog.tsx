import { useState, type FormEvent } from 'react';
import { errorMessage } from '@/api/errors';
import { Alert, Button, Modal, SelectField } from '@/components/ui';
import {
  BeneficiaryPicker,
  type PickedBeneficiary,
} from '@/features/beneficiaries/BeneficiaryPicker';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { waitlistService } from '@/services/waitlist.service';
import type { EquipmentType, WaitlistEntryResponse } from '@/types/api';
import { EQUIPMENT_TYPES, EQUIPMENT_TYPE_LABEL } from '@/types/api';

// RN29/RN31: uma posição por tipo, por ordem de chegada; havendo item livre, já é reservado (RN32).
export function EnqueueDialog({
  onClose,
  onEnqueued,
  initialBeneficiary = null,
}: {
  onClose(): void;
  onEnqueued?(entry: WaitlistEntryResponse): void;
  initialBeneficiary?: PickedBeneficiary | null;
}) {
  const [beneficiary, setBeneficiary] = useState<PickedBeneficiary | null>(initialBeneficiary);
  const [type, setType] = useState<EquipmentType | ''>('');
  const [submitted, setSubmitted] = useState(false);
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      waitlistService.enqueue({
        beneficiaryId: beneficiary?.id ?? 0,
        equipmentType: type as EquipmentType,
      }),
    onSuccess: (entry) => {
      onEnqueued?.(entry);
      onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (beneficiary && type) mutation.mutate();
  };
  return (
    <Modal
      open
      title="Incluir na fila de espera"
      description="Quando um item do tipo ficar disponível, ele é reservado automaticamente por 48 horas para o primeiro da fila."
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <BeneficiaryPicker
          value={beneficiary}
          onChange={setBeneficiary}
          disabled={initialBeneficiary !== null}
          error={submitted && !beneficiary ? 'Escolha o beneficiário.' : undefined}
        />
        <SelectField
          label="Tipo de equipamento"
          value={type}
          placeholder="Selecione"
          onChange={(e) => setType(e.target.value as EquipmentType | '')}
          options={EQUIPMENT_TYPES.map((t) => ({ value: t, label: EQUIPMENT_TYPE_LABEL[t] }))}
          error={submitted && !type ? 'Escolha o tipo.' : undefined}
        />
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Incluir na fila
          </Button>
        </div>
      </form>
    </Modal>
  );
}
