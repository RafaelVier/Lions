import { useState, type FormEvent } from 'react';
import { errorMessage } from '@/api/errors';
import { Alert, Button, Modal, SelectField, TextAreaField, TextField } from '@/components/ui';
import { EquipmentPicker } from '@/features/equipment/EquipmentPicker';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { equipmentLabel, todayIso } from '@/lib/format';
import { maintenanceService } from '@/services/maintenance.service';
import type { EquipmentResponse, MaintenanceResponse, MaintenanceType } from '@/types/api';
import { MAINTENANCE_TYPE_LABEL } from '@/types/api';

// RN36: entrada na manutenção com defeito, data e responsável técnico; o item sai de circulação.
export function OpenMaintenanceDialog({
  onClose,
  onOpened,
  equipment = null,
  equipmentId: initialEquipmentId = null,
  defaultType = 'CORRETIVA',
}: {
  onClose(): void;
  onOpened?(maintenance: MaintenanceResponse): void;
  equipment?: EquipmentResponse | null;
  equipmentId?: number | null;
  defaultType?: MaintenanceType;
}) {
  const today = todayIso();
  const [equipmentId, setEquipmentId] = useState<number | null>(
    equipment?.id ?? initialEquipmentId,
  );
  const [type, setType] = useState<MaintenanceType>(defaultType);
  const [defect, setDefect] = useState(defaultType === 'PREVENTIVA' ? 'Revisão preventiva.' : '');
  const [technician, setTechnician] = useState('');
  const [entryDate, setEntryDate] = useState(today);
  const [submitted, setSubmitted] = useState(false);
  const mutation = useRefreshingMutation({
    mutationFn: maintenanceService.open,
    onSuccess: (m) => {
      onOpened?.(m);
      onClose();
    },
  });

  const errors = {
    equipment: equipmentId === null ? 'Escolha o equipamento.' : undefined,
    defect: !defect.trim() ? 'Descreva o defeito ou o serviço.' : undefined,
    technician: !technician.trim() ? 'Informe o responsável técnico.' : undefined,
    entryDate: entryDate > today ? 'A data de entrada não pode ser futura.' : undefined,
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || equipmentId === null) return;
    mutation.mutate({
      equipmentId,
      type,
      defectDescription: defect.trim(),
      technicalResponsible: technician.trim(),
      entryDate: entryDate === today ? null : entryDate,
    });
  };

  return (
    <Modal
      open
      title="Abrir manutenção"
      description="O equipamento fica em manutenção até o administrador encerrar com o parecer."
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {equipment ? (
          <div className="rounded-lg border border-line bg-field px-3 py-2.5 text-sm font-semibold text-ink">
            {equipmentLabel(equipment)}
          </div>
        ) : (
          <EquipmentPicker
            value={equipmentId}
            onChange={setEquipmentId}
            onlyAvailable
            label="Equipamento (disponível)"
            error={submitted ? errors.equipment : undefined}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Tipo"
            value={type}
            onChange={(e) => setType(e.target.value as MaintenanceType)}
            options={(Object.keys(MAINTENANCE_TYPE_LABEL) as MaintenanceType[]).map((t) => ({
              value: t,
              label: MAINTENANCE_TYPE_LABEL[t],
            }))}
          />
          <TextField
            label="Data de entrada"
            type="date"
            max={today}
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value || today)}
            error={submitted ? errors.entryDate : undefined}
          />
        </div>
        <TextAreaField
          label="Defeito ou serviço"
          value={defect}
          maxLength={1000}
          onChange={(e) => setDefect(e.target.value)}
          error={submitted ? errors.defect : undefined}
        />
        <TextField
          label="Responsável técnico"
          placeholder="Oficina ou voluntário"
          value={technician}
          maxLength={150}
          onChange={(e) => setTechnician(e.target.value)}
          error={submitted ? errors.technician : undefined}
        />
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Abrir manutenção
          </Button>
        </div>
      </form>
    </Modal>
  );
}
