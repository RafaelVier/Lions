import { useState, type FormEvent } from 'react';
import { errorMessage } from '@/api/errors';
import { Alert, Button, Modal, SelectField, TextAreaField, TextField } from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import {
  BeneficiaryPicker,
  type PickedBeneficiary,
} from '@/features/beneficiaries/BeneficiaryPicker';
import { EquipmentPicker } from '@/features/equipment/EquipmentPicker';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { equipmentLabel, todayIso } from '@/lib/format';
import { loanService } from '@/services/loan.service';
import type { EquipmentResponse, EquipmentType, LoanResponse } from '@/types/api';
import { EQUIPMENT_TYPES, EQUIPMENT_TYPE_LABEL } from '@/types/api';

// RF05: registra a retirada. O empréstimo nasce pendente de assinatura do termo (RN21).
export function NewLoanDialog({
  onClose,
  onCreated,
  initialBeneficiary = null,
  initialEquipment = null,
}: {
  onClose(): void;
  onCreated(loan: LoanResponse): void;
  initialBeneficiary?: PickedBeneficiary | null;
  initialEquipment?: EquipmentResponse | null;
}) {
  const { isAdmin } = usePermissions();
  const today = todayIso();
  const [beneficiary, setBeneficiary] = useState<PickedBeneficiary | null>(initialBeneficiary);
  const [type, setType] = useState<EquipmentType | ''>(initialEquipment?.type ?? '');
  const [equipmentId, setEquipmentId] = useState<number | null>(initialEquipment?.id ?? null);
  const [loanDate, setLoanDate] = useState(today);
  const [justification, setJustification] = useState('');
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const retroactive = loanDate < today;
  const mutation = useRefreshingMutation({
    mutationFn: loanService.create,
    onSuccess: (loan) => onCreated(loan),
  });

  const errors = {
    beneficiary: !beneficiary ? 'Escolha o beneficiário.' : undefined,
    equipment: equipmentId === null ? 'Escolha o equipamento.' : undefined,
    loanDate: loanDate > today ? 'A data de retirada não pode ser futura.' : undefined,
    justification:
      retroactive && !justification.trim()
        ? 'Informe a justificativa do retroativo (RN22).'
        : undefined,
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || !beneficiary || equipmentId === null) return;
    mutation.mutate({
      beneficiaryId: beneficiary.id,
      equipmentId,
      loanDate: retroactive ? loanDate : null,
      retroactiveJustification: retroactive ? justification.trim() : null,
      deliveryNotes: notes.trim() || null,
    });
  };

  return (
    <Modal
      open
      title="Novo empréstimo"
      description="Depois de registrar, gere o termo em PDF e registre a assinatura para ativar o empréstimo."
      onClose={onClose}
      size="lg"
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <BeneficiaryPicker
          value={beneficiary}
          onChange={setBeneficiary}
          error={submitted ? errors.beneficiary : undefined}
        />

        {initialEquipment ? (
          <div className="rounded-lg border border-line bg-field px-3 py-2.5 text-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Equipamento
            </p>
            <p className="font-semibold text-ink">{equipmentLabel(initialEquipment)}</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <SelectField
              label="Tipo"
              value={type}
              placeholder="Todos os tipos"
              options={EQUIPMENT_TYPES.map((t) => ({ value: t, label: EQUIPMENT_TYPE_LABEL[t] }))}
              onChange={(e) => {
                setType(e.target.value as EquipmentType | '');
                setEquipmentId(null);
              }}
            />
            <EquipmentPicker
              value={equipmentId}
              onChange={setEquipmentId}
              type={type || null}
              beneficiaryId={beneficiary?.id ?? null}
              error={submitted ? errors.equipment : undefined}
            />
          </div>
        )}

        {isAdmin && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Data de retirada"
              type="date"
              max={today}
              value={loanDate}
              onChange={(e) => setLoanDate(e.target.value || today)}
              error={submitted ? errors.loanDate : undefined}
            />
            {retroactive && (
              <TextAreaField
                label="Justificativa do retroativo"
                rows={2}
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                error={submitted ? errors.justification : undefined}
              />
            )}
          </div>
        )}

        <TextAreaField
          label="Observações da entrega"
          placeholder="Estado do item, acessórios entregues…"
          value={notes}
          maxLength={2000}
          onChange={(e) => setNotes(e.target.value)}
        />

        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Registrar empréstimo
          </Button>
        </div>
      </form>
    </Modal>
  );
}
