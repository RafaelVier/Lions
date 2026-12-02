import { ApiError } from '@/api/errors';
import { formatDate, formatDateTime } from '@/lib/format';
import { mockDelay } from '@/mocks/delay';
import { buildPdf } from '@/mocks/files';
import {
  ADMIN,
  STAFF,
  addDays,
  allocate,
  audit,
  businessError,
  conflictError,
  currentRole,
  currentUsername,
  findBeneficiary,
  findEquipment,
  findLoan,
  isOpenLoan,
  loanDays,
  loanDetail,
  loanSummary,
  localDate,
  localDateTime,
  nextId,
  notFound,
  param,
  releaseReservation,
  removeEntry,
  removeFromWaitlists,
  renewalBlockers,
  requireRole,
  restrictionOf,
  setEquipmentStatus,
  setLoanStatus,
  setWaitlistStatus,
  signatoryOf,
} from '@/mocks/rules';
import { mockDb } from '@/mocks/store';
import { enqueueEntry } from '@/mocks/waitlist.mock';
import type {
  AdjustmentRequest,
  AdjustmentResponse,
  DigitalSignatureRequest,
  DownloadedFile,
  EquipmentResponse,
  LoanCreateRequest,
  LoanFilter,
  LoanOrderApprovalRequest,
  LoanOrderDecisionResponse,
  LoanOrderResponse,
  LoanResponse,
  LoanReturnRequest,
  OrderFilter,
  OrderStatus,
} from '@/types/api';
import {
  LOAN_STATUS_LABEL,
  MAINTENANCE_STATUS_LABEL,
  MAINTENANCE_TYPE_LABEL,
  OCCURRENCE_STATUS_LABEL,
  OCCURRENCE_TYPE_LABEL,
  ORDER_STATUS_LABEL,
  RETURN_CONDITION_LABEL,
} from '@/types/api';

const SIGNED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_SIGNED_BYTES = 10 * 1024 * 1024;

function fakeHash(seed: string): string {
  let h = 2166136261;
  let out = '';
  for (let round = 0; round < 8; round++) {
    for (const ch of `${seed}:${round}`)
      h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out;
}

function sameName(a: string | null, b: string | null): boolean {
  const norm = (s: string | null) =>
    (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ');
  return norm(a) === norm(b);
}

// RN17: só item disponível ou reservado para o próprio beneficiário.
function ensureLendable(e: EquipmentResponse, beneficiaryId: number): void {
  const label = e.patrimonyNumber;
  const details = { equipmentId: e.id, status: e.status };
  switch (e.status) {
    case 'DISPONIVEL':
      return;
    case 'RESERVADO':
      if (e.reservedForBeneficiaryId !== beneficiaryId) {
        throw conflictError(
          `Equipamento ${label} está reservado para outro beneficiário da fila de espera.`,
          details,
        );
      }
      return;
    case 'EMPRESTADO':
      throw conflictError(`Equipamento ${label} já está emprestado.`, details);
    case 'EM_MANUTENCAO':
      throw conflictError(
        `Equipamento ${label} está em manutenção e não pode ser emprestado.`,
        details,
      );
    case 'BAIXADO':
      throw conflictError(`Equipamento ${label} foi baixado e não pode ser emprestado.`, details);
  }
}

function setOrderStatus(order: LoanOrderResponse, status: OrderStatus): void {
  order.status = status;
  order.statusDescription = ORDER_STATUS_LABEL[status];
  order.decidedBy = currentUsername();
  order.decidedAt = localDateTime();
}

// RN32: ao emprestar, a posição do beneficiário na fila do tipo é atendida.
function markServed(beneficiaryId: number, equipment: EquipmentResponse): void {
  for (const w of mockDb.waitlist) {
    if (
      w.beneficiaryId !== beneficiaryId ||
      w.equipmentType !== equipment.type ||
      (w.status !== 'AGUARDANDO' && w.status !== 'RESERVADO')
    ) {
      continue;
    }
    const otherReservation =
      w.reservedEquipmentId !== null && w.reservedEquipmentId !== equipment.id;
    const released = otherReservation ? releaseReservation(w) : null;
    setWaitlistStatus(w, 'ATENDIDO');
    audit(
      'WaitlistEntry',
      w.id,
      'STATUS_CHANGE',
      { status: 'ATENDIDO', equipmentId: equipment.id },
      'RN32',
    );
    const order = mockDb.orders.find((o) => o.id === w.orderId && o.status === 'EM_FILA_ESPERA');
    if (order) setOrderStatus(order, 'APROVADO');
    if (released) allocate(released.id, w.id);
  }
}

// Regras de LoanService.registerLoan (RN17–RN22).
function registerLoan(req: LoanCreateRequest): LoanResponse {
  const b = findBeneficiary(req.beneficiaryId);
  const restriction = restrictionOf(b.id);
  if (restriction.blocked) {
    throw businessError(
      `Beneficiário bloqueado para novos empréstimos: ${restriction.reasons.join(' ')}`,
    );
  }
  const today = localDate();
  const loanDate = req.loanDate || today;
  if (loanDate > today) throw businessError('A data de retirada não pode ser futura.');
  const retroactive = loanDate < today;
  if (retroactive && currentRole() !== 'ROLE_ADMIN') {
    throw new ApiError(
      403,
      'Acesso negado',
      'Empréstimo retroativo só pode ser registrado por Administrador.',
    );
  }
  if (retroactive && !req.retroactiveJustification?.trim()) {
    throw businessError('Informe a justificativa do empréstimo retroativo (RN22).');
  }
  const e = findEquipment(req.equipmentId);
  ensureLendable(e, b.id);
  const open = mockDb.loans.filter((l) => l.beneficiaryId === b.id && isOpenLoan(l));
  const max = param('loan.max-active-per-beneficiary');
  if (open.length >= max) {
    throw businessError(
      `Beneficiário já possui ${open.length} empréstimo(s) em aberto (máximo ${max}).`,
    );
  }
  if (open.some((l) => l.equipmentType === e.type)) {
    throw businessError(
      `Beneficiário já possui empréstimo em aberto de ${e.typeDescription} (máximo 1 por tipo).`,
    );
  }
  if (req.orderId) {
    const order = mockDb.orders.find((o) => o.id === req.orderId);
    if (!order) throw notFound('Solicitação', req.orderId);
    if (order.beneficiaryId !== b.id) {
      throw businessError('A solicitação informada não pertence ao beneficiário.');
    }
    setOrderStatus(order, 'APROVADO');
  }

  const now = localDateTime();
  const id = nextId(mockDb.loans);
  const due = addDays(loanDate, loanDays(e.type));
  const loan: LoanResponse = {
    id,
    beneficiaryId: b.id,
    beneficiaryName: b.fullName,
    equipmentId: e.id,
    patrimonyNumber: e.patrimonyNumber,
    equipmentType: e.type,
    equipmentTypeDescription: e.typeDescription,
    orderId: req.orderId ?? null,
    status: 'PENDENTE_ASSINATURA',
    statusDescription: LOAN_STATUS_LABEL.PENDENTE_ASSINATURA,
    loanDate,
    initialExpectedReturnDate: due,
    expectedReturnDate: due,
    renewalCount: 0,
    lastRenewalDate: null,
    retroactive,
    retroactiveJustification: retroactive ? (req.retroactiveJustification?.trim() ?? null) : null,
    initialCondition: e.condition,
    deliveryNotes: req.deliveryNotes?.trim() || null,
    deliveryPhotoUrl: req.deliveryPhotoUrl?.trim() || null,
    termAvailable: true,
    termHashSha256: fakeHash(`termo-${id}-${now}`),
    termGeneratedAt: now,
    signatureType: null,
    signedAt: null,
    signedByName: null,
    signatureRegisteredBy: null,
    createdBy: currentUsername(),
    returnedAt: null,
    cancelReason: null,
    canceledBy: null,
    canceledAt: null,
    createdAt: now,
    updatedAt: now,
    overdue: false,
    daysOverdue: 0,
    dueSoon: false,
    requiresLegalGuardian: b.requiresLegalGuardian,
    signedDocumentAvailable: false,
    beneficiaryPhone: b.phone,
    signatoryName: signatoryOf(b),
    whatsappLink: null,
    canRenew: null,
    renewalBlockers: null,
    renewals: [],
    returnInfo: null,
    adjustments: [],
  };
  mockDb.loans.push(loan);
  setEquipmentStatus(e, 'EMPRESTADO');
  markServed(b.id, e);
  // RN34/RN20: termo pendente bloqueia o beneficiário, que sai das demais filas
  removeFromWaitlists(b.id, 'Termo de empréstimo pendente de assinatura.');
  audit('Loan', id, 'CREATE', {
    beneficiaryId: b.id,
    equipmentId: e.id,
    patrimonyNumber: e.patrimonyNumber,
    loanDate,
    expectedReturnDate: due,
    retroactive,
  });
  audit('Equipment', e.id, 'STATUS_CHANGE', { status: 'EMPRESTADO', loanId: id });
  return loanDetail(loan);
}

function termPdf(loan: LoanResponse): DownloadedFile {
  const b = mockDb.beneficiaries.find((x) => x.id === loan.beneficiaryId);
  const signatory = loan.signedByName ?? signatoryOf(b) ?? '';
  const lines = [
    'Lions Clube de Medianeira — Banco Ortopédico (Distrito LD-1)',
    '',
    `Empréstimo nº ${loan.id}   Gerado em ${formatDateTime(loan.termGeneratedAt)}`,
    '',
    'BENEFICIÁRIO',
    `Nome: ${b?.fullName ?? loan.beneficiaryName ?? ''}`,
    `CPF: ${b?.cpf ?? ''}   Nascimento: ${formatDate(b?.birthDate)}`,
    `Endereço: ${b ? `${b.street}, ${b.number} — ${b.neighborhood}, ${b.city}/${b.state}` : ''}`,
    `Telefone: ${b?.phone ?? ''}`,
    ...(b?.requiresLegalGuardian
      ? [`Responsável legal: ${b.legalGuardianName ?? ''} (CPF ${b.legalGuardianCpf ?? ''})`]
      : []),
    '',
    'EQUIPAMENTO',
    `${loan.equipmentTypeDescription ?? ''} — patrimônio ${loan.patrimonyNumber ?? ''}`,
    `Condição na entrega: ${loan.initialCondition ?? ''}`,
    `Data de retirada: ${formatDate(loan.loanDate)}   Devolução prevista: ${formatDate(loan.expectedReturnDate)}`,
    '',
    'CLÁUSULAS',
    '1. O empréstimo é inteiramente GRATUITO; nenhum valor pode ser cobrado do beneficiário.',
    '2. O beneficiário se responsabiliza pela guarda e conservação do equipamento.',
    '3. O equipamento deve ser devolvido até a data prevista, podendo ser renovado até 2 vezes.',
    '4. Avarias devem ser comunicadas ao Lions Clube; danos geram ocorrência e manutenção.',
    '5. Os dados pessoais são tratados conforme a LGPD, apenas para a gestão do empréstimo.',
    '',
    '',
    '______________________________________________',
    `Assinatura: ${signatory}`,
    '',
    `Hash SHA-256 do termo: ${loan.termHashSha256 ?? ''}`,
    '(Documento de demonstração gerado no navegador.)',
  ];
  return {
    blob: buildPdf('Termo de Responsabilidade — Empréstimo de Equipamento', lines),
    fileName: `termo-emprestimo-${loan.id}.pdf`,
  };
}

function signLoan(
  loan: LoanResponse,
  signer: string,
  type: 'DIGITAL' | 'FISICA_DIGITALIZADA',
): void {
  setLoanStatus(loan, loan.expectedReturnDate < localDate() ? 'ATRASADO' : 'ATIVO');
  loan.signatureType = type;
  loan.signedAt = localDateTime();
  loan.signedByName = signer;
  loan.signatureRegisteredBy = currentUsername();
  audit(
    'Loan',
    loan.id,
    'STATUS_CHANGE',
    {
      status: { old: 'PENDENTE_ASSINATURA', new: loan.status },
      signatureType: type,
      signedByName: signer,
    },
    'RN21',
  );
}

// RN06: quando exige responsável legal, quem assina deve ser o responsável.
function resolveSigner(loan: LoanResponse, informed: string | null | undefined): string {
  if (loan.status !== 'PENDENTE_ASSINATURA') {
    throw businessError(
      `Só é possível registrar assinatura de empréstimo pendente de assinatura (status atual: ${loan.status}).`,
    );
  }
  const b = mockDb.beneficiaries.find((x) => x.id === loan.beneficiaryId);
  const expected = signatoryOf(b);
  const signer = informed?.trim() || expected;
  if (!signer) throw businessError('Informe o nome de quem assina o termo.');
  if (b?.requiresLegalGuardian && !sameName(signer, expected)) {
    throw businessError(
      `Beneficiário menor de idade ou legalmente incapaz: o termo deve ser assinado pelo responsável legal (${expected}).`,
    );
  }
  return signer;
}

export const mockLoans = {
  async list(filter: LoanFilter = {}): Promise<LoanResponse[]> {
    await mockDelay();
    requireRole(STAFF);
    return mockDb.loans
      .map(loanSummary)
      .filter((l) => !filter.status || l.status === filter.status)
      .filter((l) => !filter.beneficiaryId || l.beneficiaryId === filter.beneficiaryId)
      .filter((l) => !filter.equipmentId || l.equipmentId === filter.equipmentId)
      .filter((l) => !filter.type || l.equipmentType === filter.type)
      .filter((l) => !filter.start || l.loanDate >= filter.start)
      .filter((l) => !filter.end || l.loanDate <= filter.end)
      .sort((a, b) => b.loanDate.localeCompare(a.loanDate) || b.id - a.id);
  },

  async get(id: number): Promise<LoanResponse> {
    await mockDelay();
    requireRole(STAFF);
    return loanDetail(findLoan(id));
  },

  async create(req: LoanCreateRequest): Promise<LoanResponse> {
    await mockDelay();
    requireRole(STAFF);
    return registerLoan(req);
  },

  async term(id: number): Promise<DownloadedFile> {
    await mockDelay();
    requireRole(STAFF);
    const loan = findLoan(id);
    if (!loan.termAvailable) throw notFound('Termo do empréstimo', id);
    return termPdf(loan);
  },

  async signedTerm(id: number): Promise<DownloadedFile> {
    await mockDelay();
    requireRole(STAFF);
    findLoan(id);
    const file = mockDb.signedTerms[id];
    if (!file) throw notFound('Termo assinado do empréstimo', id);
    return file;
  },

  async signDigital(id: number, req: DigitalSignatureRequest): Promise<LoanResponse> {
    await mockDelay();
    requireRole(STAFF);
    const loan = findLoan(id);
    signLoan(loan, resolveSigner(loan, req.signerName), 'DIGITAL');
    return loanDetail(loan);
  },

  async signPhysical(id: number, file: File, signerName: string | null): Promise<LoanResponse> {
    await mockDelay();
    requireRole(STAFF);
    const loan = findLoan(id);
    const signer = resolveSigner(loan, signerName);
    if (!SIGNED_TYPES.includes(file.type)) {
      throw businessError('Formato do termo assinado não suportado. Envie PDF, JPG ou PNG.');
    }
    if (file.size > MAX_SIGNED_BYTES) {
      throw new ApiError(413, 'Arquivo muito grande', 'O arquivo deve ter no máximo 10 MB.');
    }
    mockDb.signedTerms[id] = { blob: file, fileName: file.name || `termo-assinado-${id}` };
    loan.signedDocumentAvailable = true;
    signLoan(loan, signer, 'FISICA_DIGITALIZADA');
    return loanDetail(loan);
  },

  async renew(id: number): Promise<LoanResponse> {
    await mockDelay();
    requireRole(STAFF);
    const loan = findLoan(id);
    const blockers = renewalBlockers(loan);
    if (blockers.length > 0) throw businessError(blockers.join(' '));
    const previousDueDate = loan.expectedReturnDate;
    const newDueDate = addDays(previousDueDate, loanDays(loan.equipmentType ?? 'OUTROS'));
    loan.renewals = [
      ...(loan.renewals ?? []),
      {
        id:
          mockDb.loans.reduce((m, l) => Math.max(m, ...(l.renewals ?? []).map((r) => r.id)), 0) + 1,
        loanId: id,
        previousDueDate,
        newDueDate,
        renewedBy: currentUsername(),
        renewedAt: localDateTime(),
      },
    ];
    loan.expectedReturnDate = newDueDate;
    loan.renewalCount += 1;
    loan.lastRenewalDate = localDate();
    loan.updatedAt = localDateTime();
    audit(
      'Loan',
      id,
      'UPDATE',
      {
        expectedReturnDate: { old: previousDueDate, new: newDueDate },
        renewalCount: loan.renewalCount,
      },
      'RN23',
    );
    return loanDetail(loan);
  },

  async registerReturn(id: number, req: LoanReturnRequest): Promise<LoanResponse> {
    await mockDelay();
    requireRole(STAFF);
    const loan = findLoan(id);
    if (loan.returnInfo) {
      throw conflictError('A devolução deste empréstimo já foi registrada.', { loanId: id });
    }
    if (loan.status !== 'ATIVO' && loan.status !== 'ATRASADO') {
      throw businessError(
        loan.status === 'PENDENTE_ASSINATURA'
          ? 'Registre a assinatura do termo antes da devolução.'
          : `Empréstimo ${LOAN_STATUS_LABEL[loan.status].toLowerCase()} não pode receber devolução.`,
      );
    }
    const today = localDate();
    const returnDate = req.returnDate || today;
    if (returnDate > today) throw businessError('A data da devolução não pode ser futura.');
    if (returnDate < loan.loanDate) {
      throw businessError('A data da devolução não pode ser anterior à data de retirada.');
    }
    const damage = req.damageDescription?.trim() || null;
    if (req.returnCondition === 'DANIFICADO' && !damage) {
      throw businessError('Descreva a avaria do equipamento danificado.');
    }
    const now = localDateTime();
    const hasDamage = req.returnCondition !== 'BOM_ESTADO';
    setLoanStatus(loan, 'DEVOLVIDO');
    loan.returnedAt = now;
    loan.overdue = false;
    loan.daysOverdue = 0;
    loan.dueSoon = false;
    loan.returnInfo = {
      id: nextId(mockDb.loans.map((l) => ({ id: l.returnInfo?.id ?? null }))),
      loanId: id,
      returnDate,
      returnCondition: req.returnCondition,
      returnConditionDescription: RETURN_CONDITION_LABEL[req.returnCondition],
      damageDescription: damage,
      returnPhotoUrl: req.returnPhotoUrl?.trim() || null,
      hasDamage,
      receivedBy: currentUsername(),
      createdAt: now,
    };
    audit('Loan', id, 'STATUS_CHANGE', {
      status: 'DEVOLVIDO',
      returnCondition: req.returnCondition,
    });

    const e = findEquipment(loan.equipmentId ?? 0);
    e.loanCyclesSinceMaintenance += 1;
    if (hasDamage && loan.beneficiaryId !== null) {
      // RN40: avaria gera ocorrência vinculada ao beneficiário (bloqueia novos empréstimos)
      mockDb.occurrences.push({
        id: nextId(mockDb.occurrences),
        beneficiaryId: loan.beneficiaryId,
        beneficiaryName: loan.beneficiaryName,
        loanId: id,
        type: 'DANO',
        typeDescription: OCCURRENCE_TYPE_LABEL.DANO,
        status: 'ABERTA',
        statusDescription: OCCURRENCE_STATUS_LABEL.ABERTA,
        description: `Avaria na devolução do equipamento ${e.patrimonyNumber}: ${
          damage ?? `condição ${RETURN_CONDITION_LABEL[req.returnCondition]}, sem descrição`
        }`,
        automatic: true,
        createdBy: currentUsername(),
        createdAt: now,
        resolvedAt: null,
        resolvedBy: null,
        resolutionNote: null,
      });
      removeFromWaitlists(loan.beneficiaryId, 'Ocorrência de dano registrada na devolução.');
      // RN24: manutenção corretiva automática
      setEquipmentStatus(e, 'EM_MANUTENCAO');
      e.lastMaintenanceDate = today;
      mockDb.maintenances.push({
        id: nextId(mockDb.maintenances),
        equipmentId: e.id,
        patrimonyNumber: e.patrimonyNumber,
        equipmentType: e.type,
        equipmentTypeDescription: e.typeDescription,
        type: 'CORRETIVA',
        typeDescription: MAINTENANCE_TYPE_LABEL.CORRETIVA,
        status: 'EM_ANDAMENTO',
        statusDescription: MAINTENANCE_STATUS_LABEL.EM_ANDAMENTO,
        entryDate: returnDate,
        exitDate: null,
        defectDescription:
          damage ?? `Devolução com condição: ${RETURN_CONDITION_LABEL[req.returnCondition]}.`,
        technicalResponsible: null,
        verdictNotes: null,
        originLoanId: id,
        openedBy: 'sistema',
        closedBy: null,
        costs: [],
        totalCost: 0,
        createdAt: now,
        updatedAt: now,
      });
      audit(
        'Equipment',
        e.id,
        'STATUS_CHANGE',
        { status: 'EM_MANUTENCAO', loanId: id },
        'RN24',
        true,
      );
    } else {
      setEquipmentStatus(e, 'DISPONIVEL');
      audit('Equipment', e.id, 'STATUS_CHANGE', { status: 'DISPONIVEL', loanId: id }, 'RN24');
      allocate(e.id);
    }
    return loanDetail(loan);
  },

  async cancel(id: number, reason: string): Promise<LoanResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const loan = findLoan(id);
    if (!isOpenLoan(loan)) {
      throw businessError(
        `Empréstimo ${LOAN_STATUS_LABEL[loan.status].toLowerCase()} não pode ser cancelado.`,
      );
    }
    setLoanStatus(loan, 'CANCELADO');
    loan.cancelReason = reason.trim();
    loan.canceledBy = currentUsername();
    loan.canceledAt = localDateTime();
    audit('Loan', id, 'CANCEL', { reason: loan.cancelReason }, 'RN26');
    const e = mockDb.equipment.find((x) => x.id === loan.equipmentId);
    if (e?.status === 'EMPRESTADO') {
      setEquipmentStatus(e, 'DISPONIVEL');
      allocate(e.id);
    }
    return loanDetail(loan);
  },

  async addAdjustment(id: number, req: AdjustmentRequest): Promise<AdjustmentResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const loan = findLoan(id);
    if (isOpenLoan(loan)) {
      throw businessError('Ajustes só podem ser lançados em empréstimos concluídos (RN41).');
    }
    const adjustment: AdjustmentResponse = {
      id:
        mockDb.loans.reduce((m, l) => Math.max(m, ...(l.adjustments ?? []).map((a) => a.id)), 0) +
        1,
      description: req.description.trim(),
      reason: req.reason.trim(),
      registeredBy: currentUsername(),
      registeredAt: localDateTime(),
    };
    loan.adjustments = [...(loan.adjustments ?? []), adjustment];
    audit('Loan', id, 'ADJUSTMENT', { ...req }, 'RN41');
    return { ...adjustment };
  },
};

function findOrder(id: number): LoanOrderResponse {
  const order = mockDb.orders.find((o) => o.id === id);
  if (!order) throw notFound('Solicitação', id);
  return order;
}

function ensureUndecided(order: LoanOrderResponse): void {
  if (order.status !== 'PENDENTE_ANALISE' && order.status !== 'EM_FILA_ESPERA') {
    throw businessError(
      `A solicitação já foi decidida (status atual: ${order.statusDescription ?? order.status}).`,
    );
  }
}

export const mockOrders = {
  async list(filter: OrderFilter = {}): Promise<LoanOrderResponse[]> {
    await mockDelay();
    requireRole(STAFF);
    return mockDb.orders
      .filter((o) => !filter.status || o.status === filter.status)
      .filter((o) => !filter.type || o.equipmentType === filter.type)
      .filter((o) => !filter.beneficiaryId || o.beneficiaryId === filter.beneficiaryId)
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .map((o) => ({ ...o }));
  },

  async approve(id: number, req: LoanOrderApprovalRequest): Promise<LoanOrderDecisionResponse> {
    await mockDelay();
    requireRole(STAFF);
    const order = findOrder(id);
    ensureUndecided(order);
    const equipment = findEquipment(req.equipmentId);
    if (equipment.type !== order.equipmentType) {
      throw businessError('O equipamento escolhido é de outro tipo que o da solicitação.');
    }
    const loan = registerLoan({
      beneficiaryId: order.beneficiaryId ?? 0,
      equipmentId: req.equipmentId,
      orderId: id,
      loanDate: req.loanDate,
      retroactiveJustification: req.retroactiveJustification,
      deliveryNotes: req.deliveryNotes,
      deliveryPhotoUrl: req.deliveryPhotoUrl,
    });
    audit('LoanOrder', id, 'STATUS_CHANGE', { status: 'APROVADO', loanId: loan.id });
    return { order: { ...order }, loan, waitlistEntry: null };
  },

  async reject(id: number, reason: string): Promise<LoanOrderResponse> {
    await mockDelay();
    requireRole(STAFF);
    const order = findOrder(id);
    ensureUndecided(order);
    const entry = mockDb.waitlist.find(
      (w) => w.orderId === id && (w.status === 'AGUARDANDO' || w.status === 'RESERVADO'),
    );
    if (entry) removeEntry(entry, `Solicitação rejeitada: ${reason.trim()}`);
    setOrderStatus(order, 'REJEITADO');
    order.rejectionReason = reason.trim();
    audit('LoanOrder', id, 'STATUS_CHANGE', { status: 'REJEITADO', reason: order.rejectionReason });
    return { ...order };
  },

  async sendToWaitlist(id: number): Promise<LoanOrderDecisionResponse> {
    await mockDelay();
    requireRole(STAFF);
    const order = findOrder(id);
    if (order.status !== 'PENDENTE_ANALISE') {
      throw businessError('Só solicitações pendentes de análise podem ir para a fila.');
    }
    const entry = enqueueEntry({
      beneficiaryId: order.beneficiaryId ?? 0,
      equipmentType: order.equipmentType ?? 'OUTROS',
      orderId: id,
    });
    setOrderStatus(order, 'EM_FILA_ESPERA');
    audit('LoanOrder', id, 'STATUS_CHANGE', {
      status: 'EM_FILA_ESPERA',
      waitlistEntryId: entry.id,
    });
    return { order: { ...order }, loan: null, waitlistEntry: entry };
  },

  async cancel(id: number, reason: string): Promise<LoanOrderResponse> {
    await mockDelay();
    requireRole(STAFF);
    const order = findOrder(id);
    ensureUndecided(order);
    const entry = mockDb.waitlist.find(
      (w) => w.orderId === id && (w.status === 'AGUARDANDO' || w.status === 'RESERVADO'),
    );
    if (entry) removeEntry(entry, `Solicitação cancelada: ${reason.trim()}`);
    setOrderStatus(order, 'CANCELADO');
    order.rejectionReason = reason.trim();
    audit('LoanOrder', id, 'CANCEL', { reason: order.rejectionReason });
    return { ...order };
  },
};
