import { ApiError } from '@/api/errors';
import { formatCpfInput, isValidCpf, onlyDigits } from '@/lib/cpf';
import { maskCpf } from '@/lib/format';
import { mockDelay } from '@/mocks/delay';
import {
  ADMIN,
  STAFF,
  audit,
  businessError,
  clone,
  conflictError,
  currentUsername,
  findBeneficiary,
  isOpenLoan,
  loanSummary,
  localDate,
  localDateTime,
  nextId,
  notFound,
  removeFromWaitlists,
  requireRole,
  restrictionOf,
  validationError,
  waitlistPositions,
  waitlistView,
} from '@/mocks/rules';
import { mockDb } from '@/mocks/store';
import type {
  BeneficiaryFilter,
  BeneficiaryHistoryResponse,
  BeneficiaryRequest,
  BeneficiaryResponse,
  BeneficiaryRestriction,
  BeneficiarySummaryResponse,
  CepAddressResponse,
  ConsentRequest,
  OccurrenceFilter,
  OccurrenceResponse,
} from '@/types/api';
import { OCCURRENCE_STATUS_LABEL } from '@/types/api';

function ageOn(birth: string, today: string): number {
  const [by, bm, bd] = birth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age--;
  return age;
}

function summary(b: BeneficiaryResponse): BeneficiarySummaryResponse {
  return {
    id: b.id,
    fullName: b.fullName,
    maskedCpf: b.maskedCpf,
    phone: b.phone,
    city: b.city,
    state: b.state,
    active: b.active,
    anonymized: b.anonymized,
    createdAt: b.createdAt,
  };
}

function blank(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

// RN04–RN07: mesmas validações do BeneficiaryService.
function validate(req: BeneficiaryRequest, currentId: number | null, creating: boolean): void {
  const fields: Record<string, string> = {};
  if (!req.fullName?.trim()) fields.fullName = 'O nome completo é obrigatório.';
  if (!isValidCpf(req.cpf)) fields.cpf = 'CPF inválido.';
  if (!req.birthDate || req.birthDate >= localDate()) {
    fields.birthDate = 'A data de nascimento deve estar no passado.';
  }
  if (Object.keys(fields).length > 0) throw validationError(fields);

  const cpf = onlyDigits(req.cpf);
  const duplicate = mockDb.beneficiaries.find(
    (b) => b.active && b.id !== currentId && onlyDigits(b.cpf) === cpf,
  );
  if (duplicate) {
    throw conflictError('Já existe beneficiário ativo com este CPF.', { existingId: duplicate.id });
  }
  const minor = ageOn(req.birthDate, localDate()) < 18;
  if (
    (minor || req.legallyIncapable) &&
    (!blank(req.legalGuardianName) || !blank(req.legalGuardianCpf))
  ) {
    throw businessError(
      'Menor de idade ou legalmente incapaz: informe o nome e o CPF do responsável legal (RN06).',
    );
  }
  if (req.legalGuardianCpf && !isValidCpf(req.legalGuardianCpf)) {
    throw validationError({ legalGuardianCpf: 'CPF do responsável inválido.' });
  }
  if (creating && !req.consentGranted) {
    throw businessError('O consentimento para o tratamento dos dados (LGPD) é obrigatório (RN07).');
  }
}

function apply(b: BeneficiaryResponse, req: BeneficiaryRequest): void {
  const cpf = formatCpfInput(req.cpf);
  const age = ageOn(req.birthDate, localDate());
  b.fullName = req.fullName.trim();
  b.cpf = cpf;
  b.maskedCpf = maskCpf(cpf);
  b.birthDate = req.birthDate;
  b.age = age;
  b.minor = age < 18;
  b.legallyIncapable = req.legallyIncapable;
  b.requiresLegalGuardian = b.minor || req.legallyIncapable;
  b.phone = req.phone.trim();
  b.email = blank(req.email);
  b.cep = req.cep.trim();
  b.street = req.street.trim();
  b.number = req.number.trim();
  b.complement = blank(req.complement);
  b.neighborhood = req.neighborhood.trim();
  b.city = req.city.trim();
  b.state = req.state.trim().toUpperCase();
  b.alternativeContactName = req.alternativeContactName.trim();
  b.alternativeContactPhone = req.alternativeContactPhone.trim();
  b.alternativeContactRelationship = blank(req.alternativeContactRelationship);
  b.legalGuardianName = blank(req.legalGuardianName);
  b.legalGuardianCpf = req.legalGuardianCpf ? formatCpfInput(req.legalGuardianCpf) : null;
  b.legalGuardianPhone = blank(req.legalGuardianPhone);
  b.legalGuardianEmail = blank(req.legalGuardianEmail);
  b.legalGuardianRelationship = blank(req.legalGuardianRelationship);
  b.notes = blank(req.notes);
  b.updatedAt = localDateTime();
}

export const mockBeneficiaries = {
  async list(filter: BeneficiaryFilter = {}): Promise<BeneficiarySummaryResponse[]> {
    await mockDelay();
    requireRole(STAFF);
    const name = filter.name?.trim().toLowerCase();
    const document = onlyDigits(filter.document);
    return mockDb.beneficiaries
      .filter((b) => !name || b.fullName.toLowerCase().includes(name))
      .filter((b) => !document || onlyDigits(b.cpf).includes(document))
      .filter((b) => filter.active === undefined || b.active === filter.active)
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map(summary);
  },

  async get(id: number): Promise<BeneficiaryResponse> {
    await mockDelay();
    requireRole(STAFF);
    return clone(findBeneficiary(id));
  },

  async create(req: BeneficiaryRequest): Promise<BeneficiaryResponse> {
    await mockDelay();
    requireRole(STAFF);
    validate(req, null, true);
    const now = localDateTime();
    const b = {
      id: nextId(mockDb.beneficiaries),
      consentGranted: true,
      consentTimestamp: now,
      consentGivenBy: blank(req.consentGivenBy) ?? req.fullName.trim(),
      notificationChannels: req.notificationChannels,
      active: true,
      inactivatedAt: null,
      inactivationReason: null,
      anonymized: false,
      anonymizedAt: null,
      createdAt: now,
    } as BeneficiaryResponse;
    apply(b, req);
    mockDb.beneficiaries.push(b);
    audit('Beneficiary', b.id, 'CREATE', { fullName: b.fullName, consentGranted: true }, 'RN07');
    return clone(b);
  },

  async update(id: number, req: BeneficiaryRequest): Promise<BeneficiaryResponse> {
    await mockDelay();
    requireRole(STAFF);
    const b = findBeneficiary(id);
    if (b.anonymized) throw businessError('Beneficiário anonimizado não pode ser editado.');
    validate(req, id, false);
    apply(b, req);
    audit('Beneficiary', id, 'UPDATE', { fullName: b.fullName });
    return clone(b);
  },

  async updateConsent(id: number, req: ConsentRequest): Promise<BeneficiaryResponse> {
    await mockDelay();
    requireRole(STAFF);
    const b = findBeneficiary(id);
    if (!req.consentGranted) {
      throw validationError({
        consentGranted:
          'O consentimento deve ser concedido (para revogar, solicite a anonimização).',
      });
    }
    b.consentGranted = true;
    b.consentTimestamp = localDateTime();
    b.consentGivenBy = blank(req.consentGivenBy) ?? b.fullName;
    b.notificationChannels = req.notificationChannels;
    audit(
      'Beneficiary',
      id,
      'UPDATE',
      { consent: true, channels: req.notificationChannels },
      'RN47',
    );
    return clone(b);
  },

  async inactivate(id: number, reason: string): Promise<BeneficiaryResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const b = findBeneficiary(id);
    if (!b.active) throw businessError('Beneficiário já está inativo.');
    if (mockDb.loans.some((l) => l.beneficiaryId === id && isOpenLoan(l))) {
      throw businessError(
        'Beneficiário possui empréstimo em aberto: registre a devolução antes de inativar (RN08).',
      );
    }
    b.active = false;
    b.inactivatedAt = localDateTime();
    b.inactivationReason = reason.trim();
    removeFromWaitlists(id, 'Beneficiário inativo.');
    audit('Beneficiary', id, 'INACTIVATE', { reason: b.inactivationReason }, 'RN08');
    return clone(b);
  },

  async reactivate(id: number): Promise<BeneficiaryResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const b = findBeneficiary(id);
    if (b.anonymized) throw businessError('Beneficiário anonimizado não pode ser reativado.');
    if (b.active) throw businessError('Beneficiário já está ativo.');
    const cpf = onlyDigits(b.cpf);
    const duplicate = mockDb.beneficiaries.find(
      (x) => x.active && x.id !== id && onlyDigits(x.cpf) === cpf,
    );
    if (duplicate) {
      throw conflictError('Já existe beneficiário ativo com este CPF.', {
        existingId: duplicate.id,
      });
    }
    b.active = true;
    b.inactivatedAt = null;
    b.inactivationReason = null;
    audit('Beneficiary', id, 'REACTIVATE');
    return clone(b);
  },

  // RN59: remove os dados pessoais e preserva o histórico de empréstimos.
  async anonymize(id: number): Promise<BeneficiaryResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const b = findBeneficiary(id);
    if (b.anonymized) throw businessError('Beneficiário já foi anonimizado.');
    if (mockDb.loans.some((l) => l.beneficiaryId === id && isOpenLoan(l))) {
      throw businessError('Beneficiário possui empréstimo em aberto: não é possível anonimizar.');
    }
    removeFromWaitlists(id, 'Beneficiário anonimizado.');
    const now = localDateTime();
    Object.assign(b, {
      fullName: `Beneficiário anonimizado #${id}`,
      cpf: null,
      maskedCpf: null,
      phone: null,
      email: null,
      cep: null,
      street: null,
      number: null,
      complement: null,
      neighborhood: null,
      alternativeContactName: null,
      alternativeContactPhone: null,
      alternativeContactRelationship: null,
      legalGuardianName: null,
      legalGuardianCpf: null,
      legalGuardianPhone: null,
      legalGuardianEmail: null,
      legalGuardianRelationship: null,
      notes: null,
      notificationChannels: [],
      requiresLegalGuardian: false,
      active: false,
      inactivatedAt: b.inactivatedAt ?? now,
      inactivationReason: b.inactivationReason ?? 'Anonimização (LGPD).',
      anonymized: true,
      anonymizedAt: now,
      updatedAt: now,
    });
    for (const l of mockDb.loans.filter((x) => x.beneficiaryId === id))
      l.beneficiaryName = b.fullName;
    audit('Beneficiary', id, 'ANONYMIZE', {}, 'RN59');
    return clone(b);
  },

  async history(id: number): Promise<BeneficiaryHistoryResponse> {
    await mockDelay();
    requireRole(STAFF);
    const b = findBeneficiary(id);
    const positions = waitlistPositions();
    return {
      beneficiary: clone(b),
      restriction: restrictionOf(id),
      loans: mockDb.loans
        .filter((l) => l.beneficiaryId === id)
        .sort((x, y) => y.loanDate.localeCompare(x.loanDate))
        .map(loanSummary),
      orders: clone(mockDb.orders.filter((o) => o.beneficiaryId === id)),
      waitlist: mockDb.waitlist
        .filter((w) => w.beneficiaryId === id)
        .map((w) => waitlistView(w, positions)),
      occurrences: clone(mockDb.occurrences.filter((o) => o.beneficiaryId === id)),
    };
  },

  async restriction(id: number): Promise<BeneficiaryRestriction> {
    await mockDelay();
    requireRole(STAFF);
    return restrictionOf(id);
  },

  async cep(cep: string): Promise<CepAddressResponse> {
    await mockDelay();
    const digits = onlyDigits(cep);
    if (digits.length !== 8) throw validationError({ cep: 'CEP inválido (use 00000-000).' });
    if (!digits.startsWith('858')) {
      throw new ApiError(404, 'Recurso não encontrado', 'CEP não encontrado.');
    }
    return {
      cep: `${digits.slice(0, 5)}-${digits.slice(5)}`,
      street: digits === '85884000' ? null : 'Rua Argentina',
      complement: null,
      neighborhood: digits === '85884000' ? null : 'Centro',
      city: 'Medianeira',
      state: 'PR',
      ibgeCode: '4115804',
      ddd: '45',
    };
  },
};

export const mockOccurrences = {
  async list(filter: OccurrenceFilter = {}): Promise<OccurrenceResponse[]> {
    await mockDelay();
    requireRole(STAFF);
    return clone(
      mockDb.occurrences
        .filter((o) => !filter.beneficiaryId || o.beneficiaryId === filter.beneficiaryId)
        .filter((o) => !filter.status || o.status === filter.status)
        .filter((o) => !filter.type || o.type === filter.type)
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')),
    );
  },

  async resolve(id: number, note: string): Promise<OccurrenceResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const o = mockDb.occurrences.find((x) => x.id === id);
    if (!o) throw notFound('Ocorrência', id);
    if (o.status === 'RESOLVIDA') throw businessError('A ocorrência já foi resolvida.');
    o.status = 'RESOLVIDA';
    o.statusDescription = OCCURRENCE_STATUS_LABEL.RESOLVIDA;
    o.resolvedAt = localDateTime();
    o.resolvedBy = currentUsername();
    o.resolutionNote = note.trim();
    audit(
      'Occurrence',
      id,
      'STATUS_CHANGE',
      { status: 'RESOLVIDA', note: o.resolutionNote },
      'RN20',
    );
    return clone(o);
  },
};
