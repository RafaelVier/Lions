import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { z } from 'zod';
import { Alert, Button, SelectField, TextAreaField, TextField } from '@/components/ui';
import type { EquipmentCreateRequest, EquipmentResponse } from '@/types/api';
import {
  EQUIPMENT_CONDITIONS,
  EQUIPMENT_CONDITION_LABEL,
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_LABEL,
} from '@/types/api';

interface EquipmentFormValues {
  type: string;
  condition: string;
  size: string;
  manufactureYear: string;
  notes: string;
  photoUrl: string;
  specifications: { name: string; value: string }[];
}

const currentYear = new Date().getFullYear();

const schema: z.ZodType<EquipmentFormValues, EquipmentFormValues> = z.object({
  type: z.string().min(1, 'Escolha o tipo de equipamento.'),
  condition: z.string().min(1, 'Escolha a condição do equipamento.'),
  size: z.string().max(50, 'O tamanho deve ter no máximo 50 caracteres.'),
  manufactureYear: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (/^\d{4}$/.test(v) && Number(v) >= 1900 && Number(v) <= currentYear + 1),
      `Informe um ano entre 1900 e ${currentYear + 1}.`,
    ),
  notes: z.string().max(2000, 'As observações devem ter no máximo 2000 caracteres.'),
  photoUrl: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^https?:\/\/\S+$/.test(v),
      'Informe um endereço começando com http.',
    ),
  specifications: z.array(
    z.object({
      name: z.string().trim().min(1, 'Informe o nome.').max(80, 'Máximo de 80 caracteres.'),
      value: z.string().trim().min(1, 'Informe o valor.').max(255, 'Máximo de 255 caracteres.'),
    }),
  ),
});

function toFormValues(e?: EquipmentResponse): EquipmentFormValues {
  return {
    type: e?.type ?? '',
    condition: e?.condition ?? 'BOM',
    size: e?.size ?? '',
    manufactureYear: e?.manufactureYear ? String(e.manufactureYear) : '',
    notes: e?.notes ?? '',
    photoUrl: e?.photoUrl ?? '',
    specifications: e?.specifications ?? [],
  };
}

function toRequest(values: EquipmentFormValues): EquipmentCreateRequest {
  return {
    type: values.type as EquipmentCreateRequest['type'],
    condition: values.condition as EquipmentCreateRequest['condition'],
    size: values.size.trim() || null,
    manufactureYear: values.manufactureYear.trim() ? Number(values.manufactureYear) : null,
    notes: values.notes.trim() || null,
    photoUrl: values.photoUrl.trim() || null,
    specifications: values.specifications.map((s) => ({
      name: s.name.trim(),
      value: s.value.trim(),
    })),
  };
}

// Campos do cadastro de equipamento (RF03), usados no cadastro e na edição.
export function EquipmentForm({
  equipment,
  submitLabel,
  loading,
  error,
  onSubmit,
  onCancel,
}: {
  // ausente no cadastro; na edição, preenche o formulário
  equipment?: EquipmentResponse;
  submitLabel: string;
  loading?: boolean;
  error?: string | null;
  onSubmit(request: EquipmentCreateRequest): void;
  onCancel?: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<EquipmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(equipment),
  });
  const specs = useFieldArray({ control, name: 'specifications' });

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => onSubmit(toRequest(values)))}
      className="flex flex-col gap-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Tipo de equipamento"
          placeholder="Selecione"
          options={EQUIPMENT_TYPES.map((t) => ({ value: t, label: EQUIPMENT_TYPE_LABEL[t] }))}
          error={errors.type?.message}
          {...register('type')}
        />
        <SelectField
          label="Condição"
          options={EQUIPMENT_CONDITIONS.map((c) => ({
            value: c,
            label: EQUIPMENT_CONDITION_LABEL[c],
          }))}
          error={errors.condition?.message}
          {...register('condition')}
        />
        <TextField
          label="Tamanho"
          placeholder="ex: P, M, G ou 44 cm"
          error={errors.size?.message}
          {...register('size')}
        />
        <TextField
          label="Ano de fabricação"
          inputMode="numeric"
          placeholder="ex: 2022"
          error={errors.manufactureYear?.message}
          {...register('manufactureYear')}
        />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
          Especificações
        </legend>
        {specs.fields.length === 0 && (
          <p className="text-sm text-muted-fg">
            Opcional: largura do assento, peso suportado, material…
          </p>
        )}
        {specs.fields.map((field, index) => (
          <div key={field.id} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2">
            <TextField
              label={`Nome ${index + 1}`}
              placeholder="ex: Peso suportado"
              error={errors.specifications?.[index]?.name?.message}
              {...register(`specifications.${index}.name`)}
            />
            <TextField
              label={`Valor ${index + 1}`}
              placeholder="ex: 120 kg"
              error={errors.specifications?.[index]?.value?.message}
              {...register(`specifications.${index}.value`)}
            />
            <Button
              variant="ghost"
              size="sm"
              className="mt-6"
              aria-label={`Remover especificação ${index + 1}`}
              onClick={() => specs.remove(index)}
            >
              <Trash2 aria-hidden="true" className="size-4" />
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          size="sm"
          className="w-fit"
          onClick={() => specs.append({ name: '', value: '' })}
          iconLeft={<Plus className="size-4" />}
        >
          Adicionar especificação
        </Button>
      </fieldset>

      <TextAreaField label="Observações" error={errors.notes?.message} {...register('notes')} />
      <TextField
        label="Foto (endereço da imagem)"
        placeholder="https://…"
        error={errors.photoUrl?.message}
        {...register('photoUrl')}
      />

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            Cancelar
          </Button>
        )}
        <Button type="submit" loading={loading}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
