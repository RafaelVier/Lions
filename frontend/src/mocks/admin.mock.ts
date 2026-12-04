import { MOCK_PASSWORD } from '@/mocks/auth.mock';
import { mockDelay } from '@/mocks/delay';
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
  daysBetween,
  localDate,
  localDateTime,
  nextId,
  notFound,
  requireRole,
  syncLoan,
  validationError,
} from '@/mocks/rules';
import { mockMaintenances } from '@/mocks/maintenance.mock';
import { mockDb } from '@/mocks/store';
import type {
  AssistantAnswerResponse,
  AuditFilter,
  AuditLogResponse,
  DailySummaryResponse,
  HelpAudience,
  HelpContentRequest,
  HelpContentResponse,
  HelpFilter,
  NotificationFilter,
  NotificationResponse,
  PasswordChangeRequest,
  SystemParameterResponse,
  UserCreateRequest,
  UserFilter,
  UserResponse,
  UserRole,
  UserUpdateRequest,
} from '@/types/api';
import { HELP_CONTENT_TYPE_LABEL, NOTIFICATION_STATUS_LABEL, USER_ROLE_LABEL } from '@/types/api';

// ---------- usuários (RF01) ----------

const USERNAME = /^[A-Za-z0-9._-]{3,50}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const STRONG_PASSWORD_MESSAGE =
  'A senha deve ter ao menos 8 caracteres, com letra maiúscula, minúscula, número e caractere especial.';

// RN57: senha forte.
function ensureStrong(password: string): void {
  const strong =
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password);
  if (!strong) throw validationError({ newPassword: STRONG_PASSWORD_MESSAGE });
}

function findUser(id: number): UserResponse {
  const u = mockDb.users.find((x) => x.id === id);
  if (!u) throw notFound('Usuário', id);
  return u;
}

function ensureUniqueEmail(email: string, currentId: number | null): void {
  if (!EMAIL.test(email)) throw validationError({ email: 'E-mail inválido.' });
  const duplicate = mockDb.users.find(
    (u) => u.id !== currentId && u.email.toLowerCase() === email.toLowerCase(),
  );
  if (duplicate)
    throw conflictError('Já existe usuário com este e-mail.', { existingId: duplicate.id });
}

function ensureNotSelf(u: UserResponse, message: string): void {
  if (u.username === currentUsername()) throw businessError(message);
}

export const mockUsers = {
  async list(filter: UserFilter = {}): Promise<UserResponse[]> {
    await mockDelay();
    requireRole(ADMIN);
    return clone(
      mockDb.users
        .filter((u) => !filter.role || u.role === filter.role)
        .filter((u) => filter.active === undefined || u.active === filter.active)
        .sort((a, b) => a.username.localeCompare(b.username)),
    );
  },

  async create(req: UserCreateRequest): Promise<UserResponse> {
    await mockDelay();
    requireRole(ADMIN);
    if (!USERNAME.test(req.username)) {
      throw validationError({
        username:
          'O usuário deve ter de 3 a 50 caracteres (letras, números, ponto, hífen ou sublinhado).',
      });
    }
    if (mockDb.users.some((u) => u.username.toLowerCase() === req.username.toLowerCase())) {
      throw conflictError('Já existe usuário com este nome de usuário.');
    }
    ensureUniqueEmail(req.email, null);
    ensureStrong(req.password);
    const now = localDateTime();
    const user: UserResponse = {
      id: nextId(mockDb.users),
      username: req.username,
      fullName: req.fullName?.trim() || req.username,
      email: req.email.trim(),
      role: req.role,
      roleDescription: USER_ROLE_LABEL[req.role],
      active: true,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    };
    mockDb.users.push(user);
    audit('User', user.id, 'CREATE', { username: user.username, role: user.role }, 'RN02');
    return clone(user);
  },

  async update(id: number, req: UserUpdateRequest): Promise<UserResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const u = findUser(id);
    ensureUniqueEmail(req.email.trim(), id);
    u.fullName = req.fullName?.trim() || u.username;
    u.email = req.email.trim();
    u.updatedAt = localDateTime();
    audit('User', id, 'UPDATE', { fullName: u.fullName, email: u.email }, 'RN58');
    return clone(u);
  },

  async changeRole(id: number, role: UserRole): Promise<UserResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const u = findUser(id);
    ensureNotSelf(u, 'O administrador não pode alterar o próprio perfil.');
    const old = u.role;
    u.role = role;
    u.roleDescription = USER_ROLE_LABEL[role];
    u.updatedAt = localDateTime();
    audit('User', id, 'UPDATE', { role: { old, new: role } }, 'RN02');
    return clone(u);
  },

  async setActive(id: number, active: boolean): Promise<UserResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const u = findUser(id);
    if (!active) ensureNotSelf(u, 'O administrador não pode inativar o próprio usuário.');
    u.active = active;
    u.updatedAt = localDateTime();
    audit('User', id, active ? 'REACTIVATE' : 'INACTIVATE', {}, 'RN03');
    return clone(u);
  },

  async resetPassword(id: number, newPassword: string): Promise<void> {
    await mockDelay();
    requireRole(ADMIN);
    findUser(id);
    ensureStrong(newPassword);
    audit('User', id, 'UPDATE', { password: 'redefinida' }, 'RN57');
  },

  async changeOwnPassword(req: PasswordChangeRequest): Promise<void> {
    await mockDelay();
    requireRole(ANY_ROLE);
    if (req.currentPassword !== MOCK_PASSWORD) {
      throw validationError({ currentPassword: 'A senha atual está incorreta.' });
    }
    ensureStrong(req.newPassword);
    if (req.newPassword === req.currentPassword) {
      throw validationError({ newPassword: 'A nova senha deve ser diferente da atual.' });
    }
    const me = mockDb.users.find((u) => u.username === currentUsername());
    audit('User', me?.id ?? null, 'UPDATE', { password: 'alterada' }, 'RN57');
  },
};

// ---------- notificações (RF12) ----------

function sortByCreated(list: NotificationResponse[]): NotificationResponse[] {
  return [...list].sort(
    (a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.id - a.id,
  );
}

export const mockNotifications = {
  async list(filter: NotificationFilter = {}): Promise<NotificationResponse[]> {
    await mockDelay();
    requireRole(STAFF);
    return clone(
      sortByCreated(
        mockDb.notifications
          .filter((n) => !filter.status || n.status === filter.status)
          .filter((n) => !filter.type || n.type === filter.type)
          .filter((n) => !filter.recipient || n.recipientType === filter.recipient)
          .filter((n) => !filter.beneficiaryId || n.beneficiaryId === filter.beneficiaryId),
      ),
    );
  },

  async manualContacts(): Promise<NotificationResponse[]> {
    await mockDelay();
    requireRole(STAFF);
    return clone(
      sortByCreated(mockDb.notifications.filter((n) => n.status === 'AGUARDANDO_CONTATO_MANUAL')),
    );
  },

  // RN48: depois das tentativas automáticas, a equipe faz o contato e marca como concluído.
  async complete(id: number): Promise<NotificationResponse> {
    await mockDelay();
    requireRole(STAFF);
    const n = mockDb.notifications.find((x) => x.id === id);
    if (!n) throw notFound('Notificação', id);
    if (n.status !== 'AGUARDANDO_CONTATO_MANUAL') {
      throw businessError('Só notificações aguardando contato manual podem ser concluídas.');
    }
    n.status = 'CONCLUIDA_MANUALMENTE';
    n.statusDescription = NOTIFICATION_STATUS_LABEL.CONCLUIDA_MANUALMENTE;
    n.resolvedBy = currentUsername();
    n.resolvedAt = localDateTime();
    audit('Notification', id, 'STATUS_CHANGE', { status: n.status }, 'RN48');
    return clone(n);
  },

  // RN49: resumo diário ao administrador.
  async dailySummary(): Promise<DailySummaryResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const today = localDate();
    mockDb.loans.forEach(syncLoan);
    const preventiveDue = await mockMaintenances.preventiveDue();
    return {
      date: today,
      generatedAt: localDateTime(),
      overdueLoans: mockDb.loans
        .filter((l) => l.overdue)
        .map((l) => ({
          loanId: l.id,
          beneficiaryId: l.beneficiaryId,
          beneficiaryName: l.beneficiaryName,
          patrimonyNumber: l.patrimonyNumber ?? '',
          equipmentType: l.equipmentType ?? 'OUTROS',
          expectedReturnDate: l.expectedReturnDate,
          daysOverdue: l.daysOverdue,
        })),
      expiredReservations: [],
      openMaintenances: mockDb.maintenances
        .filter((m) => m.status === 'EM_ANDAMENTO')
        .map((m) => ({
          maintenanceId: m.id,
          equipmentId: m.equipmentId ?? 0,
          patrimonyNumber: m.patrimonyNumber ?? '',
          equipmentType: m.equipmentType ?? 'OUTROS',
          type: m.type,
          entryDate: m.entryDate,
          daysOpen: daysBetween(m.entryDate, today),
          technicalResponsible: m.technicalResponsible,
        })),
      preventiveDue,
    };
  },
};

// ---------- ajuda e assistente (RF13, RF14) ----------

const ROLE_AUDIENCE: Record<UserRole, HelpAudience> = {
  ROLE_ADMIN: 'ADMIN',
  ROLE_OPERATOR: 'OPERADOR',
  ROLE_VIEWER: 'CONSULTA',
};

// RN53: público + a audiência do perfil (anônimo vê só o público).
function visibleAudiences(): HelpAudience[] {
  const role = currentRole();
  return role ? ['PUBLICO', ROLE_AUDIENCE[role]] : ['PUBLICO'];
}

function findHelp(id: number): HelpContentResponse {
  const h = mockDb.help.find((x) => x.id === id);
  if (!h) throw notFound('Conteúdo de ajuda', id);
  return h;
}

function applyHelp(h: HelpContentResponse, req: HelpContentRequest): void {
  if (req.audiences.length === 0)
    throw validationError({ audiences: 'Informe ao menos um público.' });
  h.type = req.type;
  h.typeDescription = HELP_CONTENT_TYPE_LABEL[req.type];
  h.title = req.title.trim();
  h.content = req.content.trim();
  h.keywords = req.keywords?.trim() || null;
  h.audiences = req.audiences;
  h.displayOrder = req.displayOrder ?? h.displayOrder;
  h.updatedAt = localDateTime();
}

const STOPWORDS = new Set(
  'a o as os um uma de da do das dos e em no na nos nas para pra por com sem que qual quais como quando onde eu meu minha se ao aos ou posso pode preciso sobre ser tem ter voce você'.split(
    ' ',
  ),
);

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export const mockHelp = {
  async list(filter: HelpFilter = {}): Promise<HelpContentResponse[]> {
    await mockDelay();
    requireRole(ANY_ROLE);
    const all = filter.all === true && currentRole() === 'ROLE_ADMIN';
    const audiences = visibleAudiences();
    return clone(
      mockDb.help
        .filter((h) => all || (h.active && h.audiences.some((a) => audiences.includes(a))))
        .filter((h) => !filter.type || h.type === filter.type)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    );
  },

  async create(req: HelpContentRequest): Promise<HelpContentResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const now = localDateTime();
    const h = {
      id: nextId(mockDb.help),
      displayOrder: mockDb.help.length + 1,
      active: true,
      createdAt: now,
    } as HelpContentResponse;
    applyHelp(h, req);
    mockDb.help.push(h);
    audit('HelpContent', h.id, 'CREATE', { title: h.title }, 'RN53');
    return clone(h);
  },

  async update(id: number, req: HelpContentRequest): Promise<HelpContentResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const h = findHelp(id);
    applyHelp(h, req);
    audit('HelpContent', id, 'UPDATE', { title: h.title }, 'RN53');
    return clone(h);
  },

  async setActive(id: number, active: boolean): Promise<HelpContentResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const h = findHelp(id);
    h.active = active;
    h.updatedAt = localDateTime();
    audit('HelpContent', id, active ? 'REACTIVATE' : 'INACTIVATE');
    return clone(h);
  },

  // RN51: busca na base de ajuda, sem dados pessoais.
  async ask(question: string): Promise<AssistantAnswerResponse> {
    await mockDelay();
    const terms = normalize(question)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1 && !STOPWORDS.has(t));
    const audiences = visibleAudiences();
    const answers = mockDb.help
      .filter((h) => h.active && h.audiences.some((a) => audiences.includes(a)))
      .map((h) => {
        const title = normalize(h.title);
        const keywords = normalize(h.keywords ?? '');
        const content = normalize(h.content);
        const score = terms.reduce(
          (sum, t) =>
            sum +
            (title.includes(t) ? 3 : 0) +
            (keywords.includes(t) ? 2 : 0) +
            (content.includes(t) ? 1 : 0),
          0,
        );
        return { id: h.id, type: h.type, title: h.title, content: h.content, score };
      })
      .filter((a) => a.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    return {
      question,
      answers,
      message:
        terms.length === 0
          ? 'Escreva sua dúvida com algumas palavras, por exemplo: "como renovar o empréstimo".'
          : answers.length === 0
            ? 'Não encontrei uma resposta na base de ajuda. Fale com a equipe do Lions Clube.'
            : null,
    };
  },
};

// ---------- parâmetros e auditoria ----------

export const mockSettings = {
  async parameters(): Promise<SystemParameterResponse[]> {
    await mockDelay();
    requireRole(ADMIN);
    return clone(mockDb.parameters);
  },

  async updateParameter(key: string, value: string): Promise<SystemParameterResponse> {
    await mockDelay();
    requireRole(ADMIN);
    const p = mockDb.parameters.find((x) => x.key === key);
    if (!p) throw notFound('Parâmetro', key);
    const text = value.trim();
    if (!/^\d+$/.test(text) || Number(text) <= 0) {
      throw validationError({ value: 'Informe um número inteiro positivo.' });
    }
    const old = p.value;
    p.value = text;
    p.customized = text !== p.defaultValue;
    p.updatedBy = currentUsername();
    p.updatedAt = localDateTime();
    if (key === 'loan.default-days') {
      for (const t of mockDb.equipmentTypes)
        if (t.loanDays === null) t.effectiveLoanDays = Number(text);
    }
    audit('SystemParameter', key, 'UPDATE', { value: { old, new: text } });
    return clone(p);
  },

  async audit(filter: AuditFilter = {}): Promise<AuditLogResponse[]> {
    await mockDelay();
    requireRole(ADMIN);
    const entity = filter.entity?.trim().toLowerCase();
    return clone(
      mockDb.audit
        .filter((a) => !entity || a.entityName.toLowerCase() === entity)
        .filter((a) => !filter.entityId || a.entityId === filter.entityId)
        .filter((a) => !filter.start || a.occurredAt.slice(0, 10) >= filter.start)
        .filter((a) => !filter.end || a.occurredAt.slice(0, 10) <= filter.end)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id)
        .slice(0, 500),
    );
  },
};
