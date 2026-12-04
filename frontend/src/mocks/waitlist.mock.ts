import { mockDelay } from '@/mocks/delay';
import {
  ADMIN,
  STAFF,
  allocate,
  audit,
  businessError,
  conflictError,
  currentUsername,
  findBeneficiary,
  isOpenLoan,
  localDateTime,
  nextId,
  notFound,
  param,
  releaseReservation,
  removeEntry,
  requireRole,
  restrictionOf,
  setWaitlistStatus,
  waitlistPositions,
  waitlistView,
} from '@/mocks/rules';
import { mockDb } from '@/mocks/store';
import type {
  AllocationSuggestionsResponse,
  WaitlistEnqueueRequest,
  WaitlistEntryResponse,
  WaitlistFilter,
  WaitlistPriorityRequest,
} from '@/types/api';
import { EQUIPMENT_TYPES, EQUIPMENT_TYPE_LABEL } from '@/types/api';

function findEntry(id: number): WaitlistEntryResponse {
  const w = mockDb.waitlist.find((x) => x.id === id);
  if (!w) throw notFound('Posição na fila', id);
  return w;
}

function isActive(w: WaitlistEntryResponse): boolean {
  return w.status === 'AGUARDANDO' || w.status === 'RESERVADO';
}

// Inclusão na fila (RN29, RN31, RN34); também usada ao mandar uma solicitação para a fila.
export function enqueueEntry(req: WaitlistEnqueueRequest): WaitlistEntryResponse {
  const b = findBeneficiary(req.beneficiaryId);
  const restriction = restrictionOf(b.id);
  if (restriction.blocked) {
    throw businessError(
      `Beneficiário não pode entrar na fila de espera: ${restriction.reasons.join(' ')}`,
    );
  }
  const existing = mockDb.waitlist.find(
    (w) => w.beneficiaryId === b.id && w.equipmentType === req.equipmentType && isActive(w),
  );
  if (existing) {
    throw conflictError(
      `Beneficiário já possui posição ativa na fila de ${EQUIPMENT_TYPE_LABEL[req.equipmentType]}.`,
      { existingId: existing.id },
    );
  }
  const openOfType = mockDb.loans.some(
    (l) => l.beneficiaryId === b.id && isOpenLoan(l) && l.equipmentType === req.equipmentType,
  );
  if (openOfType) {
    throw businessError(
      `Beneficiário já possui empréstimo em aberto de ${EQUIPMENT_TYPE_LABEL[req.equipmentType]}.`,
    );
  }
  const now = localDateTime();
  let requestedAt = now;
  if (req.orderId) {
    const order = mockDb.orders.find((o) => o.id === req.orderId);
    if (!order) throw notFound('Solicitação', req.orderId);
    if (order.beneficiaryId !== b.id) {
      throw businessError('A solicitação informada não pertence ao beneficiário.');
    }
    if (order.equipmentType !== req.equipmentType) {
      throw businessError('O tipo de equipamento difere do tipo da solicitação.');
    }
    requestedAt = order.createdAt ?? now;
  }
  const entry: WaitlistEntryResponse = {
    id: nextId(mockDb.waitlist),
    beneficiaryId: b.id,
    beneficiaryName: b.fullName,
    equipmentType: req.equipmentType,
    equipmentTypeDescription: EQUIPMENT_TYPE_LABEL[req.equipmentType],
    orderId: req.orderId ?? null,
    status: 'AGUARDANDO',
    statusDescription: 'Aguardando',
    position: null,
    queuedAt: now,
    originalRequestedAt: requestedAt,
    priority: false,
    priorityReason: null,
    priorityJustification: null,
    priorityAuthorizedBy: null,
    beneficiaryPhone: b.phone,
    reservedEquipmentId: null,
    reservedPatrimonyNumber: null,
    reservedAt: null,
    reservationExpiresAt: null,
    consecutiveExpirations: 0,
    removedReason: null,
    closedAt: null,
    createdBy: currentUsername(),
    createdAt: now,
    updatedAt: now,
  };
  mockDb.waitlist.push(entry);
  audit('WaitlistEntry', entry.id, 'CREATE', {
    beneficiaryId: b.id,
    equipmentType: req.equipmentType,
  });
  // itens já disponíveis do tipo são reservados imediatamente (RN32)
  for (const e of mockDb.equipment.filter(
    (x) => x.type === req.equipmentType && x.status === 'DISPONIVEL',
  )) {
    if (!allocate(e.id)) break;
  }
  return waitlistView(entry);
}

const TYPE_ORDER = new Map(EQUIPMENT_TYPES.map((t, i) => [t, i]));

export const mockWaitlist = {
  async list(filter: WaitlistFilter = {}): Promise<WaitlistEntryResponse[]> {
    await mockDelay();
    requireRole(STAFF);
    const positions = waitlistPositions();
    return mockDb.waitlist
      .filter((w) => (filter.status ? w.status === filter.status : isActive(w)))
      .filter((w) => !filter.type || w.equipmentType === filter.type)
      .sort(
        (a, b) =>
          (TYPE_ORDER.get(a.equipmentType) ?? 0) - (TYPE_ORDER.get(b.equipmentType) ?? 0) ||
          (a.status === 'RESERVADO' ? 0 : 1) - (b.status === 'RESERVADO' ? 0 : 1) ||
          (positions.get(a.id) ?? 999) - (positions.get(b.id) ?? 999) ||
          (a.queuedAt ?? '').localeCompare(b.queuedAt ?? ''),
      )
      .map((w) => waitlistView(w, positions));
  },

  async enqueue(req: WaitlistEnqueueRequest): Promise<WaitlistEntryResponse> {
    await mockDelay();
    requireRole(STAFF);
    return enqueueEntry(req);
  },

  async setPriority(id: number, req: WaitlistPriorityRequest): Promise<WaitlistEntryResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const w = findEntry(id);
    if (!isActive(w)) throw businessError('Só posições ativas podem receber prioridade.');
    w.priority = true;
    w.priorityReason = req.reason;
    w.priorityJustification = req.justification.trim();
    w.priorityAuthorizedBy = currentUsername();
    w.updatedAt = localDateTime();
    audit('WaitlistEntry', id, 'UPDATE', { priority: true, priorityReason: req.reason }, 'RN30');
    return waitlistView(w);
  },

  async clearPriority(id: number): Promise<WaitlistEntryResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const w = findEntry(id);
    if (!w.priority) throw businessError('A posição não possui prioridade.');
    w.priority = false;
    w.priorityReason = null;
    w.priorityJustification = null;
    w.priorityAuthorizedBy = null;
    w.updatedAt = localDateTime();
    audit('WaitlistEntry', id, 'UPDATE', { priority: false }, 'RN30');
    return waitlistView(w);
  },

  // RN33: recusa da reserva — o item vai ao próximo; ele volta ao fim (ou sai após 2 seguidas).
  async decline(id: number): Promise<WaitlistEntryResponse> {
    await mockDelay();
    requireRole(STAFF);
    const w = findEntry(id);
    if (w.status !== 'RESERVADO') throw businessError('Só é possível recusar uma reserva ativa.');
    const released = releaseReservation(w);
    w.consecutiveExpirations += 1;
    const max = param('waitlist.max-consecutive-expirations');
    if (w.consecutiveExpirations >= max) {
      setWaitlistStatus(w, 'REMOVIDO');
      w.removedReason = `Removido após ${max} reservas expiradas ou recusadas seguidas.`;
    } else {
      setWaitlistStatus(w, 'AGUARDANDO');
      w.queuedAt = localDateTime();
      w.originalRequestedAt = w.queuedAt;
    }
    audit(
      'WaitlistEntry',
      id,
      'STATUS_CHANGE',
      { event: 'RESERVA_RECUSADA', status: w.status },
      'RN33',
    );
    if (released) allocate(released.id, w.id);
    return waitlistView(w);
  },

  async remove(id: number, reason: string): Promise<WaitlistEntryResponse> {
    await mockDelay();
    requireRole(STAFF);
    const w = findEntry(id);
    if (!isActive(w)) throw businessError('A posição já foi encerrada.');
    removeEntry(w, reason.trim());
    const order = mockDb.orders.find((o) => o.id === w.orderId && o.status === 'EM_FILA_ESPERA');
    if (order) {
      order.status = 'CANCELADO';
      order.statusDescription = 'Cancelado';
      order.rejectionReason = reason.trim();
    }
    return waitlistView(w);
  },

  // RF13/RN50: o assistente só sugere; nada é registrado.
  async suggestions(): Promise<AllocationSuggestionsResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const positions = waitlistPositions();
    const response: AllocationSuggestionsResponse = {
      generatedAt: localDateTime(),
      notice:
        'Sugestões geradas por regras. O assistente apenas sugere: a decisão e o registro continuam com a equipe (RN50).',
      suggestions: [],
      attention: [],
      summary: [],
    };
    const now = Date.now();
    for (const type of EQUIPMENT_TYPES) {
      const label = EQUIPMENT_TYPE_LABEL[type];
      const available = mockDb.equipment.filter(
        (e) => e.type === type && e.status === 'DISPONIVEL',
      );
      const reserved = mockDb.waitlist.filter(
        (w) => w.equipmentType === type && w.status === 'RESERVADO',
      );
      const waiting = mockDb.waitlist
        .filter((w) => w.equipmentType === type && w.status === 'AGUARDANDO')
        .sort((a, b) => (positions.get(a.id) ?? 999) - (positions.get(b.id) ?? 999));
      const pending = mockDb.orders
        .filter((o) => o.equipmentType === type && o.status === 'PENDENTE_ANALISE')
        .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));

      for (const w of reserved) {
        response.suggestions.push({
          equipmentType: type,
          equipmentTypeDescription: label,
          equipmentId: w.reservedEquipmentId,
          patrimonyNumber: w.reservedPatrimonyNumber,
          source: 'RESERVA',
          waitlistEntryId: w.id,
          orderId: w.orderId,
          beneficiaryId: w.beneficiaryId,
          beneficiaryName: w.beneficiaryName,
          priority: w.priority,
          position: null,
          reason: `Item reservado para ${w.beneficiaryName}: registre o empréstimo na retirada.`,
        });
        const expires = w.reservationExpiresAt ? Date.parse(w.reservationExpiresAt) : NaN;
        if (!Number.isNaN(expires) && expires - now < 12 * 3_600_000) {
          response.attention.push({
            waitlistEntryId: w.id,
            beneficiaryId: w.beneficiaryId,
            beneficiaryName: w.beneficiaryName,
            equipmentType: type,
            reasons: [
              'Reserva expira em menos de 12 horas: confirme a retirada com o beneficiário.',
            ],
          });
        }
      }
      const free = [...available];
      for (const order of pending) {
        const item = free.shift();
        if (!item) break;
        response.suggestions.push({
          equipmentType: type,
          equipmentTypeDescription: label,
          equipmentId: item.id,
          patrimonyNumber: item.patrimonyNumber,
          source: 'SOLICITACAO',
          waitlistEntryId: null,
          orderId: order.id,
          beneficiaryId: order.beneficiaryId,
          beneficiaryName: order.beneficiaryName,
          priority: false,
          position: null,
          reason: `Há item disponível: aprove a solicitação #${order.id} com ${item.patrimonyNumber}.`,
        });
      }
      for (const w of waiting) {
        if (w.beneficiaryId === null) continue;
        const restriction = restrictionOf(w.beneficiaryId);
        if (restriction.blocked) {
          response.attention.push({
            waitlistEntryId: w.id,
            beneficiaryId: w.beneficiaryId,
            beneficiaryName: w.beneficiaryName,
            equipmentType: type,
            reasons: restriction.reasons,
          });
        }
      }
      if (waiting.length > 0 && available.length === 0) {
        const first = waiting[0];
        response.suggestions.push({
          equipmentType: type,
          equipmentTypeDescription: label,
          equipmentId: null,
          patrimonyNumber: null,
          source: 'FILA',
          waitlistEntryId: first.id,
          orderId: first.orderId,
          beneficiaryId: first.beneficiaryId,
          beneficiaryName: first.beneficiaryName,
          priority: first.priority,
          position: positions.get(first.id) ?? null,
          reason: `Sem itens disponíveis: ${first.beneficiaryName} é o próximo a receber a reserva quando um item for devolvido ou liberado da manutenção.`,
        });
      }
      response.summary.push({
        equipmentType: type,
        equipmentTypeDescription: label,
        available: available.length,
        reserved: reserved.length,
        waiting: waiting.length,
        pendingOrders: pending.length,
      });
    }
    return response;
  },
};
