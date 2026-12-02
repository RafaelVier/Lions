// Regras do backend reproduzidas sobre o banco em memória (mocks/store.ts), para o modo
// demonstração se comportar como a API: bloqueios (RN20), renovação (RN23), fila (RN29–RN34)...
import { ApiError } from '@/api/errors';
import { getSession } from '@/features/auth/session';
import { formatDate } from '@/lib/format';
import { mockDb } from '@/mocks/store';
import { whatsAppLink } from '@/mocks/data/records';
import type {
  AuditAction,
  BeneficiaryResponse,
  BeneficiaryRestriction,
  EquipmentResponse,
  EquipmentStatus,
  EquipmentType,
  LoanResponse,
  LoanStatus,
  NotificationResponse,
  NotificationType,
  UserRole,
  WaitlistEntryResponse,
  WaitlistStatus,
} from '@/types/api';
import {
  AUDIT_ACTION_LABEL,
  EQUIPMENT_STATUS_LABEL,
  EQUIPMENT_TYPES,
  LOAN_STATUS_LABEL,
  NOTIFICATION_STATUS_LABEL,
  NOTIFICATION_TYPE_LABEL,
  WAITLIST_STATUS_LABEL,
} from '@/types/api';

// ---------- datas (LocalDate / LocalDateTime sem fuso, como o backend) ----------

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function localDateTime(d: Date = new Date()): string {
  return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return localDate(new Date(y, m - 1, d + days));
}

// Dias de `from` até `to` (datas YYYY-MM-DD).
export function daysBetween(from: string, to: string): number {
  const day = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d) / 86_400_000;
  };
  return day(to) - day(from);
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function nextId(list: readonly { id: number | null }[]): number {
  return list.reduce((max, item) => Math.max(max, item.id ?? 0), 0) + 1;
}

// ---------- erros no formato da API ----------

export function notFound(entity: string, id: unknown): ApiError {
  return new ApiError(404, 'Recurso não encontrado', `${entity} não encontrado: ${String(id)}.`);
}

export function businessError(detail: string): ApiError {
  return new ApiError(422, 'Regra de negócio', detail);
}

export function conflictError(detail: string, extras: Record<string, unknown> = {}): ApiError {
  return new ApiError(409, 'Conflito', detail, {}, extras);
}

export function validationError(fields: Record<string, string>): ApiError {
  return new ApiError(400, 'Dados inválidos', 'Verifique os campos informados.', fields);
}

// ---------- usuário corrente e perfis ----------

export const ADMIN: UserRole[] = ['ROLE_ADMIN'];
export const STAFF: UserRole[] = ['ROLE_ADMIN', 'ROLE_OPERATOR'];
export const ANY_ROLE: UserRole[] = ['ROLE_ADMIN', 'ROLE_OPERATOR', 'ROLE_VIEWER'];

export function currentUsername(): string {
  return getSession()?.username ?? 'anônimo';
}

export function currentRole(): UserRole | null {
  return getSession()?.role ?? null;
}

// Mesmo @PreAuthorize dos controllers.
export function requireRole(roles: UserRole[]): void {
  const role = currentRole();
  if (role === null)
    throw new ApiError(401, 'Não autenticado', 'Sessão expirada. Entre novamente.');
  if (!roles.includes(role)) {
    throw new ApiError(403, 'Acesso negado', 'Seu perfil não tem permissão para esta operação.');
  }
}

// ---------- parâmetros ----------

export function param(key: string): number {
  const p = mockDb.parameters.find((x) => x.key === key);
  return Number(p?.value ?? p?.defaultValue ?? 0);
}

export function loanDays(type: EquipmentType): number {
  return mockDb.equipmentTypes.find((t) => t.code === type)?.loanDays ?? param('loan.default-days');
}

// ---------- auditoria (RN58) ----------

export function audit(
  entityName: string,
  entityId: number | string | null,
  action: AuditAction,
  details: Record<string, unknown> = {},
  originRule: string | null = null,
  automatic = false,
): void {
  mockDb.audit.unshift({
    id: nextId(mockDb.audit),
    entityName,
    entityId: entityId === null ? null : String(entityId),
    action,
    actionDescription: AUDIT_ACTION_LABEL[action],
    username: automatic ? 'sistema' : currentUsername(),
    automatic,
    originRule,
    details,
    occurredAt: localDateTime(),
  });
}

// ---------- buscas ----------

export function findEquipment(id: number): EquipmentResponse {
  const e = mockDb.equipment.find((x) => x.id === id);
  if (!e) throw notFound('Equipamento', id);
  return e;
}

export function findBeneficiary(id: number): BeneficiaryResponse {
  const b = mockDb.beneficiaries.find((x) => x.id === id);
  if (!b) throw notFound('Beneficiário', id);
  return b;
}

export function findLoan(id: number): LoanResponse {
  const l = mockDb.loans.find((x) => x.id === id);
  if (!l) throw notFound('Empréstimo', id);
  return l;
}

export function setEquipmentStatus(e: EquipmentResponse, status: EquipmentStatus): void {
  e.status = status;
  e.statusDescription = EQUIPMENT_STATUS_LABEL[status];
  if (status !== 'RESERVADO') e.reservedForBeneficiaryId = null;
  e.updatedAt = localDateTime();
  e.version = (e.version ?? 0) + 1;
}

// ---------- empréstimos ----------

const OPEN_LOAN: LoanStatus[] = ['PENDENTE_ASSINATURA', 'ATIVO', 'ATRASADO'];

export function isOpenLoan(l: LoanResponse): boolean {
  return OPEN_LOAN.includes(l.status);
}

export function setLoanStatus(l: LoanResponse, status: LoanStatus): void {
  l.status = status;
  l.statusDescription = LOAN_STATUS_LABEL[status];
  l.updatedAt = localDateTime();
}

// O backend marca os atrasos numa rotina diária (RN27); aqui é recalculado a cada leitura.
export function syncLoan(l: LoanResponse): void {
  const today = localDate();
  if (l.status === 'ATIVO' || l.status === 'ATRASADO') {
    const status: LoanStatus = l.expectedReturnDate < today ? 'ATRASADO' : 'ATIVO';
    if (status !== l.status) setLoanStatus(l, status);
  }
  const open = isOpenLoan(l);
  l.overdue = open && l.expectedReturnDate < today;
  l.daysOverdue = l.overdue ? daysBetween(l.expectedReturnDate, today) : 0;
  const until = daysBetween(today, l.expectedReturnDate);
  l.dueSoon = open && !l.overdue && until >= 0 && until <= param('loan.renewal-window-days');
}

export function hasWaitingFor(type: EquipmentType): boolean {
  return mockDb.waitlist.some((w) => w.equipmentType === type && w.status === 'AGUARDANDO');
}

// Mesmas mensagens de Loan.renewalBlockers (RN23).
export function renewalBlockers(l: LoanResponse): string[] {
  const reasons: string[] = [];
  const today = localDate();
  if (l.status === 'ATRASADO' || (l.status === 'ATIVO' && l.expectedReturnDate < today)) {
    reasons.push('Empréstimo em atraso não pode ser renovado.');
  } else if (l.status !== 'ATIVO') {
    reasons.push(`Só empréstimos ativos podem ser renovados (status atual: ${l.status}).`);
  }
  const max = param('loan.max-renewals');
  if (l.renewalCount >= max) reasons.push(`Limite de ${max} renovações atingido.`);
  if (l.equipmentType && hasWaitingFor(l.equipmentType)) {
    reasons.push('Há fila de espera para este tipo de equipamento.');
  }
  const windowStart = addDays(l.expectedReturnDate, -param('loan.renewal-window-days'));
  if (today < windowStart) {
    reasons.push(`Renovação permitida somente a partir de ${formatDate(windowStart)}.`);
  }
  return reasons;
}

export function signatoryOf(b: BeneficiaryResponse | undefined): string | null {
  if (!b) return null;
  return b.requiresLegalGuardian ? b.legalGuardianName : b.fullName;
}

function reminderMessage(l: LoanResponse, b: BeneficiaryResponse): string {
  const first = b.fullName.split(' ')[0];
  const item = `${l.equipmentTypeDescription ?? 'equipamento'} ${l.patrimonyNumber ?? ''}`.trim();
  return l.overdue
    ? `Olá, ${first}! A devolução do(a) ${item} venceu em ${formatDate(l.expectedReturnDate)}. Entre em contato com o Lions Clube.`
    : `Olá, ${first}! O empréstimo do(a) ${item} vence em ${formatDate(l.expectedReturnDate)}.`;
}

// Resposta da listagem (sem os detalhes calculados).
export function loanSummary(l: LoanResponse): LoanResponse {
  syncLoan(l);
  const out = clone(l);
  const b = mockDb.beneficiaries.find((x) => x.id === l.beneficiaryId);
  out.beneficiaryName = b?.fullName ?? l.beneficiaryName;
  out.requiresLegalGuardian = b?.requiresLegalGuardian ?? false;
  out.signatoryName = l.signedByName ?? signatoryOf(b);
  out.canRenew = null;
  out.renewalBlockers = null;
  out.whatsappLink = null;
  return out;
}

// Resposta do GET /emprestimos/{id} e das operações (com renovações, devolução e bloqueios).
export function loanDetail(l: LoanResponse): LoanResponse {
  const out = loanSummary(l);
  const b = mockDb.beneficiaries.find((x) => x.id === l.beneficiaryId);
  out.beneficiaryPhone = b?.phone ?? null;
  out.renewals = clone(l.renewals ?? []);
  out.returnInfo = clone(l.returnInfo);
  out.adjustments = clone(l.adjustments ?? []);
  out.signedDocumentAvailable = l.signedDocumentAvailable;
  if (isOpenLoan(l)) {
    const blockers = renewalBlockers(l);
    out.canRenew = blockers.length === 0;
    out.renewalBlockers = blockers;
    out.whatsappLink = b ? whatsAppLink(b.phone, reminderMessage(out, b)) : null;
  }
  return out;
}

// ---------- beneficiário (RN20) ----------

export function hasOpenOccurrence(beneficiaryId: number): boolean {
  return mockDb.occurrences.some((o) => o.beneficiaryId === beneficiaryId && o.status === 'ABERTA');
}

export function restrictionOf(beneficiaryId: number): BeneficiaryRestriction {
  const b = findBeneficiary(beneficiaryId);
  const open = mockDb.loans.filter((l) => l.beneficiaryId === beneficiaryId && isOpenLoan(l));
  open.forEach(syncLoan);
  const hasOverdueLoan = open.some((l) => l.overdue);
  const hasPendingSignature = open.some((l) => l.status === 'PENDENTE_ASSINATURA');
  const occurrence = hasOpenOccurrence(beneficiaryId);
  const reasons: string[] = [];
  if (b.anonymized) reasons.push('Beneficiário anonimizado.');
  else if (!b.active) reasons.push('Beneficiário inativo.');
  if (hasOverdueLoan) reasons.push('Possui empréstimo em atraso.');
  if (hasPendingSignature) reasons.push('Possui termo de empréstimo pendente de assinatura.');
  if (occurrence) reasons.push('Possui ocorrência aberta (dano ou inadimplência).');
  return {
    blocked: reasons.length > 0,
    hasOpenLoan: open.length > 0,
    hasOpenOccurrence: occurrence,
    reasons,
    hasOverdueLoan,
    hasPendingSignature,
    inactive: !b.active,
  };
}

// ---------- notificações (RF12) ----------

export function notify(input: {
  beneficiaryId: number | null;
  loanId?: number | null;
  type: NotificationType;
  message: string;
}): void {
  const b = input.beneficiaryId
    ? mockDb.beneficiaries.find((x) => x.id === input.beneficiaryId)
    : undefined;
  const channels = b?.notificationChannels ?? [];
  // sem provedor contratado o SMS cai no contato manual (RN48); WhatsApp e e-mail "enviam"
  const channel = channels.includes('WHATSAPP') ? 'WHATSAPP' : (channels[0] ?? null);
  const sent = channel === 'WHATSAPP' || channel === 'EMAIL';
  const status: NotificationResponse['status'] = sent ? 'ENVIADA' : 'AGUARDANDO_CONTATO_MANUAL';
  const now = localDateTime();
  mockDb.notifications.unshift({
    id: nextId(mockDb.notifications),
    recipientType: b ? 'BENEFICIARIO' : 'ADMINISTRADOR',
    beneficiaryId: b?.id ?? null,
    beneficiaryName: b?.fullName ?? null,
    beneficiaryPhone: b?.phone ?? null,
    loanId: input.loanId ?? null,
    channel,
    type: input.type,
    typeDescription: NOTIFICATION_TYPE_LABEL[input.type],
    message: input.message,
    status,
    statusDescription: NOTIFICATION_STATUS_LABEL[status],
    attempts: sent ? 1 : param('notification.max-attempts'),
    lastError: sent ? null : 'Canal sem credenciais configuradas.',
    waLink: !sent && b ? whatsAppLink(b.phone, input.message) : null,
    referenceDate: localDate(),
    sentAt: sent ? now : null,
    resolvedBy: null,
    resolvedAt: null,
    createdAt: now,
  });
}

// ---------- fila de espera (RN29–RN34) ----------

// Ordem efetiva por tipo: prioridade primeiro, depois a data original do pedido (FIFO).
export function waitlistPositions(): Map<number, number> {
  const positions = new Map<number, number>();
  for (const type of EQUIPMENT_TYPES) {
    mockDb.waitlist
      .filter((w) => w.equipmentType === type && w.status === 'AGUARDANDO')
      .sort(
        (a, b) =>
          Number(b.priority) - Number(a.priority) ||
          (a.originalRequestedAt ?? '').localeCompare(b.originalRequestedAt ?? '') ||
          a.id - b.id,
      )
      .forEach((w, index) => positions.set(w.id, index + 1));
  }
  return positions;
}

export function waitlistView(
  w: WaitlistEntryResponse,
  positions: Map<number, number> = waitlistPositions(),
): WaitlistEntryResponse {
  const out = clone(w);
  out.position = positions.get(w.id) ?? null;
  return out;
}

export function setWaitlistStatus(w: WaitlistEntryResponse, status: WaitlistStatus): void {
  w.status = status;
  w.statusDescription = WAITLIST_STATUS_LABEL[status];
  w.updatedAt = localDateTime();
  if (status === 'ATENDIDO' || status === 'REMOVIDO') w.closedAt = localDateTime();
}

// Libera a reserva do item (volta a DISPONIVEL) e devolve o equipamento, se havia.
export function releaseReservation(w: WaitlistEntryResponse): EquipmentResponse | null {
  const id = w.reservedEquipmentId;
  w.reservedEquipmentId = null;
  w.reservedPatrimonyNumber = null;
  w.reservedAt = null;
  w.reservationExpiresAt = null;
  if (id === null) return null;
  const e = mockDb.equipment.find((x) => x.id === id);
  if (!e || e.status !== 'RESERVADO') return null;
  setEquipmentStatus(e, 'DISPONIVEL');
  return e;
}

export function removeEntry(w: WaitlistEntryResponse, reason: string, automatic = false): void {
  const released = releaseReservation(w);
  setWaitlistStatus(w, 'REMOVIDO');
  w.removedReason = reason;
  audit(
    'WaitlistEntry',
    w.id,
    'STATUS_CHANGE',
    { status: 'REMOVIDO', reason },
    automatic ? 'RN34' : null,
    automatic,
  );
  if (released) allocate(released.id, w.id);
}

// RN34: beneficiário bloqueado ou inativo sai das filas.
export function removeFromWaitlists(beneficiaryId: number, reason: string): void {
  for (const w of mockDb.waitlist) {
    if (
      w.beneficiaryId === beneficiaryId &&
      (w.status === 'AGUARDANDO' || w.status === 'RESERVADO')
    ) {
      removeEntry(w, `Removido automaticamente: ${reason}`, true);
    }
  }
}

// RN32: item disponível vai reservado para o primeiro da fila do tipo, por 48 h.
export function allocate(
  equipmentId: number,
  excludeEntryId: number | null = null,
): WaitlistEntryResponse | null {
  const e = mockDb.equipment.find((x) => x.id === equipmentId);
  if (!e || e.status !== 'DISPONIVEL') return null;
  const positions = waitlistPositions();
  const candidates = mockDb.waitlist
    .filter(
      (w) => w.equipmentType === e.type && w.status === 'AGUARDANDO' && w.id !== excludeEntryId,
    )
    .sort((a, b) => (positions.get(a.id) ?? 999) - (positions.get(b.id) ?? 999));
  for (const entry of candidates) {
    if (entry.beneficiaryId !== null && restrictionOf(entry.beneficiaryId).blocked) {
      removeEntry(entry, 'Removido automaticamente: beneficiário bloqueado ou inativo.', true);
      continue;
    }
    const now = new Date();
    const expires = new Date(now.getTime() + param('waitlist.reservation-hours') * 3_600_000);
    setWaitlistStatus(entry, 'RESERVADO');
    entry.reservedEquipmentId = e.id;
    entry.reservedPatrimonyNumber = e.patrimonyNumber;
    entry.reservedAt = localDateTime(now);
    entry.reservationExpiresAt = localDateTime(expires);
    setEquipmentStatus(e, 'RESERVADO');
    e.reservedForBeneficiaryId = entry.beneficiaryId;
    audit(
      'WaitlistEntry',
      entry.id,
      'STATUS_CHANGE',
      { status: 'RESERVADO', equipmentId: e.id },
      'RN32',
      true,
    );
    notify({
      beneficiaryId: entry.beneficiaryId,
      type: 'RESERVA_DISPONIVEL',
      message: `Olá! O equipamento ${e.patrimonyNumber} (${e.typeDescription}) está reservado para você por ${param('waitlist.reservation-hours')} horas. Venha retirar no Lions Clube.`,
    });
    return entry;
  }
  return null;
}
