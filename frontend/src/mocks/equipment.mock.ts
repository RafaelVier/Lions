import { mockDelay } from '@/mocks/delay';
import { buildDemoQrSvg } from '@/mocks/files';
import {
  ADMIN,
  ANY_ROLE,
  STAFF,
  audit,
  businessError,
  clone,
  conflictError,
  currentRole,
  currentUsername,
  findEquipment,
  isOpenLoan,
  localDate,
  localDateTime,
  loanSummary,
  nextId,
  notFound,
  requireRole,
  setEquipmentStatus,
  allocate,
} from '@/mocks/rules';
import { mockDb } from '@/mocks/store';
import type {
  DownloadedFile,
  EquipmentCreateRequest,
  EquipmentFilter,
  EquipmentHistoryResponse,
  EquipmentOperation,
  EquipmentResponse,
  EquipmentScanResponse,
  EquipmentType,
  EquipmentTypeResponse,
  EquipmentTypeUpdateRequest,
  EquipmentUpdateRequest,
  WriteOffRequest,
} from '@/types/api';
import {
  EQUIPMENT_CONDITION_LABEL,
  EQUIPMENT_TYPE_LABEL,
  MAINTENANCE_STATUS_LABEL,
} from '@/types/api';

const TYPE_CODE: Record<EquipmentType, string> = {
  CADEIRA_DE_RODAS: 'CR',
  CADEIRA_DE_BANHO: 'CB',
  ANDADOR: 'AN',
  MULETAS: 'MU',
  OUTROS: 'OU',
};

function nextPatrimony(type: EquipmentType): string {
  const prefix = `LCM-${TYPE_CODE[type]}-`;
  const max = mockDb.equipment
    .filter((e) => e.patrimonyNumber.startsWith(prefix))
    .reduce((m, e) => Math.max(m, Number(e.patrimonyNumber.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

// Aceita o patrimônio em qualquer caixa (o QR traz só o número de patrimônio — RN10).
function findByCode(code: string): EquipmentResponse {
  const normalized = code.trim().toUpperCase();
  if (!normalized) throw businessError('Informe o código (número de patrimônio) lido no QR Code.');
  const e = mockDb.equipment.find((x) => x.patrimonyNumber.toUpperCase() === normalized);
  if (!e) throw notFound('Equipamento', normalized);
  return e;
}

// Mesmas regras do EquipmentService.scan (RN15): só as operações possíveis ao perfil.
function operationsFor(e: EquipmentResponse): EquipmentOperation[] {
  const admin = currentRole() === 'ROLE_ADMIN';
  const ops: EquipmentOperation[] = [];
  const openLoan = mockDb.loans.find((l) => l.equipmentId === e.id && isOpenLoan(l));
  switch (e.status) {
    case 'DISPONIVEL':
      ops.push('EMPRESTAR', 'ABRIR_MANUTENCAO');
      if (admin) ops.push('BAIXAR');
      break;
    case 'RESERVADO':
      ops.push('EMPRESTAR');
      break;
    case 'EMPRESTADO':
      if (openLoan?.status === 'PENDENTE_ASSINATURA') ops.push('REGISTRAR_ASSINATURA');
      else if (openLoan) ops.push('REGISTRAR_DEVOLUCAO', 'RENOVAR');
      break;
    case 'EM_MANUTENCAO':
      ops.push('LANCAR_CUSTO', 'ENCERRAR_MANUTENCAO');
      if (admin) ops.push('BAIXAR');
      break;
    case 'BAIXADO':
      break;
  }
  if (e.status !== 'BAIXADO') ops.push('EDITAR', 'IMPRIMIR_QRCODE');
  ops.push('VER_HISTORICO');
  return ops;
}

function validateYear(year: number | null | undefined): void {
  if (year !== null && year !== undefined && (year < 1900 || year > 2100)) {
    throw businessError('Ano de fabricação inválido.');
  }
}

export const mockEquipment = {
  async list(filter: EquipmentFilter = {}): Promise<EquipmentResponse[]> {
    await mockDelay();
    requireRole(ANY_ROLE);
    return clone(
      mockDb.equipment
        .filter((e) => !filter.status || e.status === filter.status)
        .filter((e) => !filter.type || e.type === filter.type)
        .filter((e) => !filter.condition || e.condition === filter.condition)
        .sort((a, b) => a.patrimonyNumber.localeCompare(b.patrimonyNumber)),
    );
  },

  async getById(id: number): Promise<EquipmentResponse> {
    await mockDelay();
    requireRole(ANY_ROLE);
    return clone(findEquipment(id));
  },

  async getByPatrimony(code: string): Promise<EquipmentResponse> {
    await mockDelay();
    requireRole(ANY_ROLE);
    return clone(findByCode(code));
  },

  async scan(code: string): Promise<EquipmentScanResponse> {
    await mockDelay();
    requireRole(STAFF);
    const e = findByCode(code);
    const loan = mockDb.loans.find((l) => l.equipmentId === e.id && isOpenLoan(l));
    const maintenance = mockDb.maintenances.find(
      (m) => m.equipmentId === e.id && m.status === 'EM_ANDAMENTO',
    );
    const reservedFor = mockDb.beneficiaries.find((b) => b.id === e.reservedForBeneficiaryId);
    return {
      equipment: clone(e),
      availableOperations: operationsFor(e),
      currentLoanId: loan?.id ?? null,
      currentBeneficiaryId: loan?.beneficiaryId ?? null,
      currentBeneficiaryName: loan?.beneficiaryName ?? null,
      expectedReturnDate: loan?.expectedReturnDate ?? null,
      openMaintenanceId: maintenance?.id ?? null,
      reservedForBeneficiaryId: e.reservedForBeneficiaryId,
      reservedForBeneficiaryName: reservedFor?.fullName ?? null,
    };
  },

  async history(id: number): Promise<EquipmentHistoryResponse> {
    await mockDelay();
    requireRole(STAFF);
    const e = findEquipment(id);
    const loans = mockDb.loans
      .filter((l) => l.equipmentId === id)
      .sort((a, b) => b.loanDate.localeCompare(a.loanDate))
      .map(loanSummary);
    const maintenances = mockDb.maintenances
      .filter((m) => m.equipmentId === id)
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
    return {
      equipment: clone(e),
      loans,
      maintenances: clone(maintenances),
      loanCount: loans.length,
      totalMaintenanceCost:
        Math.round(maintenances.reduce((sum, m) => sum + m.totalCost, 0) * 100) / 100,
    };
  },

  async create(req: EquipmentCreateRequest): Promise<EquipmentResponse> {
    await mockDelay();
    requireRole(STAFF);
    validateYear(req.manufactureYear);
    const now = localDateTime();
    const e: EquipmentResponse = {
      id: nextId(mockDb.equipment),
      patrimonyNumber: nextPatrimony(req.type),
      type: req.type,
      typeDescription: EQUIPMENT_TYPE_LABEL[req.type],
      size: req.size || null,
      manufactureYear: req.manufactureYear ?? null,
      specifications: req.specifications ?? [],
      condition: req.condition,
      conditionDescription: EQUIPMENT_CONDITION_LABEL[req.condition],
      status: 'DISPONIVEL',
      statusDescription: 'Disponível',
      notes: req.notes || null,
      photoUrl: req.photoUrl || null,
      reservedForBeneficiaryId: null,
      writeOffReason: null,
      writeOffNotes: null,
      writeOffDate: null,
      writeOffBy: null,
      lastMaintenanceDate: null,
      loanCyclesSinceMaintenance: 0,
      version: 0,
      createdAt: now,
      updatedAt: now,
    };
    mockDb.equipment.push(e);
    audit('Equipment', e.id, 'CREATE', { patrimonyNumber: e.patrimonyNumber, type: e.type });
    // já entra na alocação da fila (RN32)
    allocate(e.id);
    return clone(e);
  },

  async update(id: number, req: EquipmentUpdateRequest): Promise<EquipmentResponse> {
    await mockDelay();
    requireRole(STAFF);
    const e = findEquipment(id);
    if (e.status === 'BAIXADO') throw businessError('Equipamento baixado não pode ser editado.');
    validateYear(req.manufactureYear);
    if (req.type) {
      e.type = req.type;
      e.typeDescription = EQUIPMENT_TYPE_LABEL[req.type];
    }
    if (req.condition) {
      e.condition = req.condition;
      e.conditionDescription = EQUIPMENT_CONDITION_LABEL[req.condition];
    }
    if (req.size !== undefined && req.size !== null) e.size = req.size || null;
    if (req.manufactureYear !== undefined && req.manufactureYear !== null) {
      e.manufactureYear = req.manufactureYear;
    }
    if (req.specifications) e.specifications = req.specifications;
    if (req.notes !== undefined && req.notes !== null) e.notes = req.notes || null;
    if (req.photoUrl !== undefined && req.photoUrl !== null) e.photoUrl = req.photoUrl || null;
    e.updatedAt = localDateTime();
    e.version = (e.version ?? 0) + 1;
    audit('Equipment', e.id, 'UPDATE', { ...req });
    return clone(e);
  },

  async writeOff(id: number, req: WriteOffRequest): Promise<EquipmentResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const e = findEquipment(id);
    if (e.status !== 'DISPONIVEL' && e.status !== 'EM_MANUTENCAO') {
      throw conflictError(
        `Só é possível dar baixa em equipamento disponível ou em manutenção (status atual: ${e.statusDescription}).`,
      );
    }
    const maintenance = mockDb.maintenances.find(
      (m) => m.equipmentId === id && m.status === 'EM_ANDAMENTO',
    );
    if (maintenance) {
      maintenance.status = 'CONCLUIDA_INSERVIVEL';
      maintenance.statusDescription = MAINTENANCE_STATUS_LABEL.CONCLUIDA_INSERVIVEL;
      maintenance.exitDate = localDate();
      maintenance.closedBy = currentUsername();
      maintenance.verdictNotes = req.notes || 'Baixa do equipamento.';
    }
    setEquipmentStatus(e, 'BAIXADO');
    e.writeOffReason = req.reason;
    e.writeOffNotes = req.notes || null;
    e.writeOffDate = localDate();
    e.writeOffBy = currentUsername();
    audit('Equipment', e.id, 'STATUS_CHANGE', { status: 'BAIXADO', reason: req.reason }, 'RN13');
    return clone(e);
  },

  async qrCode(id: number): Promise<DownloadedFile> {
    await mockDelay();
    requireRole(STAFF);
    const e = findEquipment(id);
    return { blob: buildDemoQrSvg(e.patrimonyNumber), fileName: `qrcode-equipamento-${id}.svg` };
  },

  async types(): Promise<EquipmentTypeResponse[]> {
    await mockDelay();
    requireRole(ANY_ROLE);
    return clone(mockDb.equipmentTypes);
  },

  async updateType(
    code: EquipmentType,
    req: EquipmentTypeUpdateRequest,
  ): Promise<EquipmentTypeResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const t = mockDb.equipmentTypes.find((x) => x.code === code);
    if (!t) throw notFound('Tipo de equipamento', code);
    if (req.loanDays !== null && (req.loanDays < 1 || req.loanDays > 3650)) {
      throw businessError('O prazo deve ser de 1 a 3650 dias.');
    }
    const defaultDays = Number(
      mockDb.parameters.find((p) => p.key === 'loan.default-days')?.value ?? 30,
    );
    t.description = req.description.trim();
    t.loanDays = req.loanDays;
    t.effectiveLoanDays = req.loanDays ?? defaultDays;
    t.updatedBy = currentUsername();
    t.updatedAt = localDateTime();
    audit('EquipmentType', code, 'UPDATE', { ...req }, 'RN18');
    return clone(t);
  },
};
