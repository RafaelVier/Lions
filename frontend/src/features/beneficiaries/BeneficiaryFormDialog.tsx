import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Search } from 'lucide-react';
import { Link } from 'react-router';
import { z } from 'zod';
import { errorMessage, isApiError } from '@/api/errors';
import { Alert, Button, CheckboxField, Modal, TextAreaField, TextField } from '@/components/ui';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import {
  formatCepInput,
  formatCpfInput,
  formatPhoneInput,
  isValidCpf,
  onlyDigits,
} from '@/lib/cpf';
import { todayIso } from '@/lib/format';
import { beneficiaryService } from '@/services/beneficiary.service';
import type { BeneficiaryRequest, BeneficiaryResponse, NotificationChannel } from '@/types/api';
import { NOTIFICATION_CHANNELS, NOTIFICATION_CHANNEL_LABEL } from '@/types/api';

interface FormValues {
  fullName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  email: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  alternativeContactName: string;
  alternativeContactPhone: string;
  alternativeContactRelationship: string;
  legallyIncapable: boolean;
  legalGuardianName: string;
  legalGuardianCpf: string;
  legalGuardianPhone: string;
  legalGuardianEmail: string;
  legalGuardianRelationship: string;
  notes: string;
  consentGranted: boolean;
  consentGivenBy: string;
  notificationChannels: NotificationChannel[];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ageOn(birth: string, today: string): number {
  const [by, bm, bd] = birth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age--;
  return age;
}

function isMinor(birth: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(birth) && ageOn(birth, todayIso()) < 18;
}

const required = (message: string) => z.string().trim().min(1, message);

// RN04–RN07: mesmas regras do backend, para o erro aparecer antes de enviar.
function makeSchema(creating: boolean): z.ZodType<FormValues, FormValues> {
  return z
    .object({
      fullName: required('O nome completo é obrigatório.').max(150, 'Máximo de 150 caracteres.'),
      cpf: z.string().refine(isValidCpf, 'CPF inválido.'),
      birthDate: z
        .string()
        .refine(
          (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v < todayIso(),
          'Informe uma data de nascimento no passado.',
        ),
      phone: required('O telefone (WhatsApp) é obrigatório.').max(25),
      email: z
        .string()
        .trim()
        .refine((v) => v === '' || EMAIL.test(v), 'E-mail inválido.'),
      cep: z.string().refine((v) => onlyDigits(v).length === 8, 'CEP inválido (00000-000).'),
      street: required('O logradouro é obrigatório.').max(150),
      number: required('O número é obrigatório.').max(20),
      complement: z.string().max(100),
      neighborhood: required('O bairro é obrigatório.').max(80),
      city: required('A cidade é obrigatória.').max(80),
      state: z
        .string()
        .trim()
        .refine((v) => /^[A-Za-z]{2}$/.test(v), 'UF inválida (2 letras).'),
      alternativeContactName: required('O contato alternativo é obrigatório.').max(150),
      alternativeContactPhone: required('O telefone do contato alternativo é obrigatório.').max(25),
      alternativeContactRelationship: z.string().max(60),
      legallyIncapable: z.boolean(),
      legalGuardianName: z.string().max(150),
      legalGuardianCpf: z.string(),
      legalGuardianPhone: z.string().max(25),
      legalGuardianEmail: z
        .string()
        .trim()
        .refine((v) => v === '' || EMAIL.test(v), 'E-mail inválido.'),
      legalGuardianRelationship: z.string().max(60),
      notes: z.string().max(2000),
      consentGranted: z.boolean(),
      consentGivenBy: z.string().max(150),
      notificationChannels: z.array(z.enum(['WHATSAPP', 'SMS', 'EMAIL'])),
    })
    .superRefine((v, ctx) => {
      if (isMinor(v.birthDate) || v.legallyIncapable) {
        if (!v.legalGuardianName.trim()) {
          ctx.addIssue({
            code: 'custom',
            path: ['legalGuardianName'],
            message: 'Informe o responsável legal (RN06).',
          });
        }
        if (!isValidCpf(v.legalGuardianCpf)) {
          ctx.addIssue({
            code: 'custom',
            path: ['legalGuardianCpf'],
            message: 'Informe um CPF válido do responsável.',
          });
        }
      } else if (v.legalGuardianCpf && !isValidCpf(v.legalGuardianCpf)) {
        ctx.addIssue({
          code: 'custom',
          path: ['legalGuardianCpf'],
          message: 'CPF do responsável inválido.',
        });
      }
      if (creating && !v.consentGranted) {
        ctx.addIssue({
          code: 'custom',
          path: ['consentGranted'],
          message: 'O consentimento LGPD é obrigatório (RN07).',
        });
      }
      if (v.notificationChannels.includes('EMAIL') && !v.email.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['email'],
          message: 'Informe o e-mail para avisos por e-mail.',
        });
      }
    });
}

function toValues(b?: BeneficiaryResponse): FormValues {
  return {
    fullName: b?.fullName ?? '',
    cpf: b?.cpf ?? '',
    birthDate: b?.birthDate ?? '',
    phone: b?.phone ?? '',
    email: b?.email ?? '',
    cep: b?.cep ?? '',
    street: b?.street ?? '',
    number: b?.number ?? '',
    complement: b?.complement ?? '',
    neighborhood: b?.neighborhood ?? '',
    city: b?.city ?? '',
    state: b?.state ?? '',
    alternativeContactName: b?.alternativeContactName ?? '',
    alternativeContactPhone: b?.alternativeContactPhone ?? '',
    alternativeContactRelationship: b?.alternativeContactRelationship ?? '',
    legallyIncapable: b?.legallyIncapable ?? false,
    legalGuardianName: b?.legalGuardianName ?? '',
    legalGuardianCpf: b?.legalGuardianCpf ?? '',
    legalGuardianPhone: b?.legalGuardianPhone ?? '',
    legalGuardianEmail: b?.legalGuardianEmail ?? '',
    legalGuardianRelationship: b?.legalGuardianRelationship ?? '',
    notes: b?.notes ?? '',
    consentGranted: b?.consentGranted ?? false,
    consentGivenBy: b?.consentGivenBy ?? '',
    notificationChannels: b?.notificationChannels ?? ['WHATSAPP'],
  };
}

const orNull = (v: string) => (v.trim() ? v.trim() : null);

function toRequest(v: FormValues): BeneficiaryRequest {
  const guardian = isMinor(v.birthDate) || v.legallyIncapable || v.legalGuardianName.trim() !== '';
  return {
    fullName: v.fullName.trim(),
    cpf: formatCpfInput(v.cpf),
    birthDate: v.birthDate,
    phone: v.phone.trim(),
    email: orNull(v.email),
    cep: formatCepInput(v.cep),
    street: v.street.trim(),
    number: v.number.trim(),
    complement: orNull(v.complement),
    neighborhood: v.neighborhood.trim(),
    city: v.city.trim(),
    state: v.state.trim().toUpperCase(),
    alternativeContactName: v.alternativeContactName.trim(),
    alternativeContactPhone: v.alternativeContactPhone.trim(),
    alternativeContactRelationship: orNull(v.alternativeContactRelationship),
    legallyIncapable: v.legallyIncapable,
    legalGuardianName: guardian ? orNull(v.legalGuardianName) : null,
    legalGuardianCpf: guardian && v.legalGuardianCpf ? formatCpfInput(v.legalGuardianCpf) : null,
    legalGuardianPhone: guardian ? orNull(v.legalGuardianPhone) : null,
    legalGuardianEmail: guardian ? orNull(v.legalGuardianEmail) : null,
    legalGuardianRelationship: guardian ? orNull(v.legalGuardianRelationship) : null,
    notes: orNull(v.notes),
    consentGranted: v.consentGranted,
    consentGivenBy: orNull(v.consentGivenBy),
    notificationChannels: v.notificationChannels,
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-bold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

// RF02: cadastro e edição de beneficiário com endereço, contato alternativo, responsável legal e LGPD.
export function BeneficiaryFormDialog({
  beneficiary,
  onClose,
  onSaved,
}: {
  beneficiary?: BeneficiaryResponse;
  onClose(): void;
  onSaved(beneficiary: BeneficiaryResponse): void;
}) {
  const creating = !beneficiary;
  const [cepMessage, setCepMessage] = useState<string | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(makeSchema(creating)),
    defaultValues: toValues(beneficiary),
  });

  const birthDate = useWatch({ control, name: 'birthDate' });
  const incapable = useWatch({ control, name: 'legallyIncapable' });
  const channels = useWatch({ control, name: 'notificationChannels' });
  const needsGuardian = isMinor(birthDate) || incapable;

  const mutation = useRefreshingMutation({
    mutationFn: (req: BeneficiaryRequest) =>
      beneficiary ? beneficiaryService.update(beneficiary.id, req) : beneficiaryService.create(req),
    onSuccess: onSaved,
  });
  // Consulta (não grava): preenche o endereço a partir do CEP (ViaCEP no backend).
  const lookupCep = async () => {
    const value = getValues('cep');
    setCepMessage(null);
    if (onlyDigits(value).length !== 8) {
      setCepMessage('Digite os 8 números do CEP.');
      return;
    }
    setCepLoading(true);
    try {
      const address = await beneficiaryService.cep(value);
      if (address.street) setValue('street', address.street);
      if (address.neighborhood) setValue('neighborhood', address.neighborhood);
      if (address.city) setValue('city', address.city);
      if (address.state) setValue('state', address.state);
      setCepMessage(
        address.street ? null : 'CEP geral da cidade: preencha o logradouro e o bairro.',
      );
    } catch (e) {
      setCepMessage(errorMessage(e));
    } finally {
      setCepLoading(false);
    }
  };

  const toggleChannel = (channel: NotificationChannel, checked: boolean) => {
    const current = getValues('notificationChannels');
    setValue(
      'notificationChannels',
      checked ? [...current, channel] : current.filter((c) => c !== channel),
      { shouldValidate: true },
    );
  };

  const existingId =
    isApiError(mutation.error) && mutation.error.status === 409
      ? Number(mutation.error.extras.existingId)
      : NaN;

  return (
    <Modal
      open
      title={creating ? 'Novo beneficiário' : `Editar ${beneficiary.fullName}`}
      description="Campos com dados pessoais são tratados conforme a LGPD."
      onClose={onClose}
      size="xl"
    >
      <form
        noValidate
        onSubmit={handleSubmit((v) => mutation.mutate(toRequest(v)))}
        className="flex flex-col gap-6"
      >
        <Section title="Identificação">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-1">
              <TextField
                label="Nome completo"
                error={errors.fullName?.message}
                {...register('fullName')}
              />
            </div>
            <TextField
              label="CPF"
              inputMode="numeric"
              placeholder="000.000.000-00"
              error={errors.cpf?.message}
              {...register('cpf', {
                onChange: (e) => setValue('cpf', formatCpfInput(e.target.value)),
              })}
            />
            <TextField
              label="Data de nascimento"
              type="date"
              max={todayIso()}
              error={errors.birthDate?.message}
              {...register('birthDate')}
            />
          </div>
          <CheckboxField
            label="Legalmente incapaz"
            description="Exige responsável legal, como para menores de 18 anos (RN06)."
            {...register('legallyIncapable')}
          />
        </Section>

        <Section title="Contato">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Telefone (WhatsApp)"
              inputMode="tel"
              placeholder="(45) 99999-0000"
              error={errors.phone?.message}
              {...register('phone', {
                onChange: (e) => setValue('phone', formatPhoneInput(e.target.value)),
              })}
            />
            <TextField
              label="E-mail"
              type="email"
              error={errors.email?.message}
              {...register('email')}
            />
          </div>
        </Section>

        <Section title="Endereço">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <TextField
              label="CEP"
              inputMode="numeric"
              placeholder="00000-000"
              error={errors.cep?.message}
              {...register('cep', {
                onChange: (e) => setValue('cep', formatCepInput(e.target.value)),
              })}
            />
            <Button
              variant="secondary"
              onClick={() => void lookupCep()}
              loading={cepLoading}
              iconLeft={<Search className="size-4" />}
            >
              Buscar CEP
            </Button>
          </div>
          {cepMessage && <p className="text-xs text-muted-fg">{cepMessage}</p>}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
            <TextField label="Logradouro" error={errors.street?.message} {...register('street')} />
            <TextField label="Número" error={errors.number?.message} {...register('number')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <TextField
              label="Complemento"
              error={errors.complement?.message}
              {...register('complement')}
            />
            <TextField
              label="Bairro"
              error={errors.neighborhood?.message}
              {...register('neighborhood')}
            />
            <TextField label="Cidade" error={errors.city?.message} {...register('city')} />
            <TextField
              label="UF"
              maxLength={2}
              error={errors.state?.message}
              {...register('state')}
            />
          </div>
        </Section>

        <Section title="Contato alternativo">
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField
              label="Nome"
              error={errors.alternativeContactName?.message}
              {...register('alternativeContactName')}
            />
            <TextField
              label="Telefone"
              inputMode="tel"
              error={errors.alternativeContactPhone?.message}
              {...register('alternativeContactPhone', {
                onChange: (e) =>
                  setValue('alternativeContactPhone', formatPhoneInput(e.target.value)),
              })}
            />
            <TextField label="Parentesco" {...register('alternativeContactRelationship')} />
          </div>
        </Section>

        {needsGuardian && (
          <Section title="Responsável legal (obrigatório)">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <TextField
                label="Nome"
                error={errors.legalGuardianName?.message}
                {...register('legalGuardianName')}
              />
              <TextField
                label="CPF"
                inputMode="numeric"
                error={errors.legalGuardianCpf?.message}
                {...register('legalGuardianCpf', {
                  onChange: (e) => setValue('legalGuardianCpf', formatCpfInput(e.target.value)),
                })}
              />
              <TextField label="Parentesco" {...register('legalGuardianRelationship')} />
              <TextField
                label="Telefone"
                inputMode="tel"
                {...register('legalGuardianPhone', {
                  onChange: (e) => setValue('legalGuardianPhone', formatPhoneInput(e.target.value)),
                })}
              />
              <TextField
                label="E-mail"
                type="email"
                error={errors.legalGuardianEmail?.message}
                {...register('legalGuardianEmail')}
              />
            </div>
          </Section>
        )}

        <TextAreaField label="Observações" error={errors.notes?.message} {...register('notes')} />

        {creating && (
          <Section title="Consentimento (LGPD)">
            <CheckboxField
              label="O beneficiário (ou responsável) autoriza o uso dos dados para a gestão do empréstimo e o envio de avisos."
              error={errors.consentGranted?.message}
              {...register('consentGranted')}
            />
            <TextField
              label="Quem deu o consentimento"
              placeholder="Nome do beneficiário ou responsável"
              {...register('consentGivenBy')}
            />
            <div
              className="flex flex-wrap gap-4"
              role="group"
              aria-label="Canais de aviso autorizados"
            >
              {NOTIFICATION_CHANNELS.map((c) => (
                <CheckboxField
                  key={c}
                  label={NOTIFICATION_CHANNEL_LABEL[c]}
                  checked={channels.includes(c)}
                  onChange={(e) => toggleChannel(c, e.target.checked)}
                />
              ))}
            </div>
          </Section>
        )}

        {mutation.isError && (
          <Alert tone="danger">
            {errorMessage(mutation.error)}
            {!Number.isNaN(existingId) && (
              <>
                {' '}
                <Link
                  to={`/beneficiarios/${existingId}`}
                  className="font-semibold underline"
                  onClick={onClose}
                >
                  Abrir o cadastro existente
                </Link>
              </>
            )}
          </Alert>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            {creating ? 'Cadastrar beneficiário' : 'Salvar alterações'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
