import { ApiError } from '@/api/errors';
import { mockDelay } from '@/mocks/delay';
import {
  ADMIN,
  STAFF,
  addDays,
  allocate,
  audit,
  businessError,
  clone,
  conflictError,
  currentRole,
  currentUsername,
  findEquipment,
  localDate,
  localDateTime,
  nextId,
  notFound,
  param,
  requireRole,
  setEquipmentStatus,
} from '@/mocks/rules';
import { mockDb } from '@/mocks/store';
import type {
  MaintenanceCloseRequest,
  MaintenanceCostRequest,
  MaintenanceCreateRequest,
  MaintenanceFilter,
  MaintenanceResponse,
  MaintenanceUpdateRequest,
  PreventiveMaintenanceDue,
} from '@/types/api';
import { COST_TYPE_LABEL, MAINTENANCE_STATUS_LABEL, MAINTENANCE_TYPE_LABEL } from '@/types/api';

function findMaintenance(id: number): MaintenanceResponse {
  const m = mockDb.maintenances.find((x) => x.id === id);
  if (!m) throw notFound('Manutenção', id);
  return m;
}

function ensureOpen(m: MaintenanceResponse): void {
  if (m.status !== 'EM_ANDAMENTO') {
    throw businessError('Manutenção encerrada não pode ser editada; use um lançamento de ajuste.');
  }
}

export const mockMaintenances = {
  async list(filter: MaintenanceFilter = {}): Promise<MaintenanceResponse[]> {
    await mockDelay();
    requireRole(STAFF);
    return clone(
      mockDb.maintenances
        .filter((m) => !filter.status || m.status === filter.status)
        .filter((m) => !filter.equipmentId || m.equipmentId === filter.equipmentId)
        .filter((m) => !filter.type || m.type === filter.type)
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id),
    );
  },

  async get(id: number): Promise<MaintenanceResponse> {
    await mockDelay();
    requireRole(STAFF);
    return clone(findMaintenance(id));
  },

  // RN36: defeito, data de entrada e responsável técnico; o item passa a EM_MANUTENCAO.
  async open(req: MaintenanceCreateRequest): Promise<MaintenanceResponse> {
    await mockDelay();
    requireRole(STAFF);
    const e = findEquipment(req.equipmentId);
    if (e.status === 'EM_MANUTENCAO') {
      throw conflictError(`Equipamento ${e.patrimonyNumber} já está em manutenção.`);
    }
    if (e.status !== 'DISPONIVEL') {
      throw businessError(
        `Só é possível abrir manutenção de equipamento disponível (status atual: ${e.statusDescription}).`,
      );
    }
    const entryDate = req.entryDate || localDate();
    if (entryDate > localDate()) throw businessError('A data de entrada não pode ser futura.');
    const type = req.type ?? 'CORRETIVA';
    const now = localDateTime();
    const m: MaintenanceResponse = {
      id: nextId(mockDb.maintenances),
      equipmentId: e.id,
      patrimonyNumber: e.patrimonyNumber,
      equipmentType: e.type,
      equipmentTypeDescription: e.typeDescription,
      type,
      typeDescription: MAINTENANCE_TYPE_LABEL[type],
      status: 'EM_ANDAMENTO',
      statusDescription: MAINTENANCE_STATUS_LABEL.EM_ANDAMENTO,
      entryDate,
      exitDate: null,
      defectDescription: req.defectDescription.trim(),
      technicalResponsible: req.technicalResponsible.trim(),
      verdictNotes: null,
      originLoanId: null,
      openedBy: currentUsername(),
      closedBy: null,
      costs: [],
      totalCost: 0,
      createdAt: now,
      updatedAt: now,
    };
    mockDb.maintenances.push(m);
    setEquipmentStatus(e, 'EM_MANUTENCAO');
    e.lastMaintenanceDate = entryDate;
    audit('Maintenance', m.id, 'CREATE', { equipmentId: e.id, type }, 'RN36');
    audit('Equipment', e.id, 'STATUS_CHANGE', { status: 'EM_MANUTENCAO', maintenanceId: m.id });
    return clone(m);
  },

  async update(id: number, req: MaintenanceUpdateRequest): Promise<MaintenanceResponse> {
    await mockDelay();
    requireRole(STAFF);
    const m = findMaintenance(id);
    ensureOpen(m);
    if (req.defectDescription?.trim()) m.defectDescription = req.defectDescription.trim();
    if (req.technicalResponsible?.trim()) m.technicalResponsible = req.technicalResponsible.trim();
    m.updatedAt = localDateTime();
    audit('Maintenance', id, 'UPDATE', { ...req });
    return clone(m);
  },

  // RN38 (custo comum) e RN41 (ajuste, só Admin, pode ser negativo e em qualquer status).
  async addCost(id: number, req: MaintenanceCostRequest): Promise<MaintenanceResponse> {
    await mockDelay();
    requireRole(STAFF);
    const m = findMaintenance(id);
    if (req.adjustment) {
      if (currentRole() !== 'ROLE_ADMIN') {
        throw new ApiError(
          403,
          'Acesso negado',
          'Lançamento de ajuste é permitido somente ao Administrador.',
        );
      }
      if (!req.adjustmentReason?.trim()) throw businessError('Informe o motivo do ajuste (RN41).');
    } else {
      ensureOpen(m);
      if (req.amount < 0) throw businessError('O valor do custo não pode ser negativo.');
    }
    m.costs.push({
      id: mockDb.maintenances.reduce((max, x) => Math.max(max, ...x.costs.map((c) => c.id)), 0) + 1,
      type: req.type,
      typeDescription: COST_TYPE_LABEL[req.type],
      description: req.description.trim(),
      partReplaced: req.partReplaced?.trim() || null,
      amount: Math.round(req.amount * 100) / 100,
      adjustment: req.adjustment,
      adjustmentReason: req.adjustment ? (req.adjustmentReason?.trim() ?? null) : null,
      registeredBy: currentUsername(),
      registeredAt: localDateTime(),
    });
    m.totalCost = Math.round(m.costs.reduce((sum, c) => sum + c.amount, 0) * 100) / 100;
    m.updatedAt = localDateTime();
    audit(
      'Maintenance',
      id,
      req.adjustment ? 'ADJUSTMENT' : 'UPDATE',
      {
        cost: req.amount,
        type: req.type,
      },
      req.adjustment ? 'RN41' : 'RN38',
    );
    return clone(m);
  },

  // UC23: só o Admin encerra; APTO → disponível (e fila), INSERVÍVEL → baixa.
  async close(id: number, req: MaintenanceCloseRequest): Promise<MaintenanceResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const m = findMaintenance(id);
    ensureOpen(m);
    const e = findEquipment(m.equipmentId ?? 0);
    const today = localDate();
    const apt = req.verdict === 'APTO';
    m.status = apt ? 'CONCLUIDA_APTO' : 'CONCLUIDA_INSERVIVEL';
    m.statusDescription = MAINTENANCE_STATUS_LABEL[m.status];
    m.exitDate = today;
    m.verdictNotes = req.notes?.trim() || null;
    m.closedBy = currentUsername();
    m.updatedAt = localDateTime();
    e.lastMaintenanceDate = today;
    if (apt) {
      e.loanCyclesSinceMaintenance = 0;
      setEquipmentStatus(e, 'DISPONIVEL');
      audit('Maintenance', id, 'STATUS_CHANGE', { verdict: 'APTO' }, 'RN37');
      allocate(e.id);
    } else {
      setEquipmentStatus(e, 'BAIXADO');
      e.writeOffReason = 'INSERVIVEL';
      e.writeOffNotes = m.verdictNotes;
      e.writeOffDate = today;
      e.writeOffBy = currentUsername();
      audit('Maintenance', id, 'STATUS_CHANGE', { verdict: 'INSERVIVEL' }, 'RN37');
    }
    return clone(m);
  },

  // RN39: preventiva a cada 12 meses ou 10 ciclos de empréstimo.
  async preventiveDue(): Promise<PreventiveMaintenanceDue[]> {
    await mockDelay();
    requireRole(STAFF);
    const months = param('maintenance.preventive-months');
    const cycles = param('maintenance.preventive-loan-cycles');
    const limit = addDays(localDate(), -Math.round(months * 30.4));
    return mockDb.equipment
      .filter(
        (e) => e.status === 'DISPONIVEL' || e.status === 'RESERVADO' || e.status === 'EMPRESTADO',
      )
      .flatMap((e) => {
        const reasons: string[] = [];
        if (e.loanCyclesSinceMaintenance >= cycles) {
          reasons.push(
            `${e.loanCyclesSinceMaintenance} ciclos de empréstimo desde a última manutenção`,
          );
        }
        if (e.lastMaintenanceDate && e.lastMaintenanceDate <= limit) {
          reasons.push(`mais de ${months} meses sem manutenção`);
        }
        if (reasons.length === 0) return [];
        return [
          {
            equipmentId: e.id,
            patrimonyNumber: e.patrimonyNumber,
            type: e.type,
            lastMaintenanceDate: e.lastMaintenanceDate,
            loanCycles: e.loanCyclesSinceMaintenance,
            reason: reasons.join('; '),
          },
        ];
      });
  },
};
