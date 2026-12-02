import { config } from '@/api/config';
import { http } from '@/api/http';
import { toQuery } from '@/lib/query';
import { mockHelp, mockNotifications, mockSettings, mockUsers } from '@/mocks/admin.mock';
import type {
  AssistantAnswerResponse,
  AuditFilter,
  AuditLogResponse,
  DailySummaryResponse,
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

// RF01 — /usuarios (só Admin) e PUT /auth/senha (qualquer usuário logado).
export const userService = {
  list(filter: UserFilter = {}): Promise<UserResponse[]> {
    if (config.useMocks) return mockUsers.list(filter);
    return http.get('/usuarios' + toQuery({ perfil: filter.role, ativo: filter.active }));
  },

  create(req: UserCreateRequest): Promise<UserResponse> {
    if (config.useMocks) return mockUsers.create(req);
    return http.post('/usuarios', req);
  },

  update(id: number, req: UserUpdateRequest): Promise<UserResponse> {
    if (config.useMocks) return mockUsers.update(id, req);
    return http.put(`/usuarios/${id}`, req);
  },

  changeRole(id: number, role: UserRole): Promise<UserResponse> {
    if (config.useMocks) return mockUsers.changeRole(id, role);
    return http.patch(`/usuarios/${id}/perfil`, { role });
  },

  setActive(id: number, active: boolean): Promise<UserResponse> {
    if (config.useMocks) return mockUsers.setActive(id, active);
    return http.patch(`/usuarios/${id}/${active ? 'ativar' : 'inativar'}`);
  },

  resetPassword(id: number, newPassword: string): Promise<void> {
    if (config.useMocks) return mockUsers.resetPassword(id, newPassword);
    return http.patch(`/usuarios/${id}/senha`, { newPassword });
  },

  changeOwnPassword(req: PasswordChangeRequest): Promise<void> {
    if (config.useMocks) return mockUsers.changeOwnPassword(req);
    return http.put('/auth/senha', req);
  },
};

// RF12 — /notificacoes (Admin e Operador).
export const notificationService = {
  list(filter: NotificationFilter = {}): Promise<NotificationResponse[]> {
    if (config.useMocks) return mockNotifications.list(filter);
    return http.get(
      '/notificacoes' +
        toQuery({
          status: filter.status,
          tipo: filter.type,
          destinatario: filter.recipient,
          beneficiarioId: filter.beneficiaryId,
        }),
    );
  },

  manualContacts(): Promise<NotificationResponse[]> {
    if (config.useMocks) return mockNotifications.manualContacts();
    return http.get('/notificacoes/contatos-manuais');
  },

  complete(id: number): Promise<NotificationResponse> {
    if (config.useMocks) return mockNotifications.complete(id);
    return http.patch(`/notificacoes/${id}/concluir`);
  },

  dailySummary(): Promise<DailySummaryResponse> {
    if (config.useMocks) return mockNotifications.dailySummary();
    return http.get('/notificacoes/resumo-diario');
  },
};

// RF14 — /ajuda; RF13 — GET /assistente/perguntas (FAQ por palavras-chave).
export const helpService = {
  list(filter: HelpFilter = {}): Promise<HelpContentResponse[]> {
    if (config.useMocks) return mockHelp.list(filter);
    return http.get('/ajuda' + toQuery({ tipo: filter.type, todos: filter.all || undefined }));
  },

  create(req: HelpContentRequest): Promise<HelpContentResponse> {
    if (config.useMocks) return mockHelp.create(req);
    return http.post('/ajuda', req);
  },

  update(id: number, req: HelpContentRequest): Promise<HelpContentResponse> {
    if (config.useMocks) return mockHelp.update(id, req);
    return http.put(`/ajuda/${id}`, req);
  },

  setActive(id: number, active: boolean): Promise<HelpContentResponse> {
    if (config.useMocks) return mockHelp.setActive(id, active);
    return http.patch(`/ajuda/${id}/${active ? 'ativar' : 'inativar'}`);
  },

  ask(question: string): Promise<AssistantAnswerResponse> {
    if (config.useMocks) return mockHelp.ask(question);
    return http.get('/assistente/perguntas' + toQuery({ q: question.trim() }));
  },
};

// Administração — /parametros e /auditoria (só Admin).
export const settingsService = {
  parameters(): Promise<SystemParameterResponse[]> {
    if (config.useMocks) return mockSettings.parameters();
    return http.get('/parametros');
  },

  updateParameter(key: string, value: string): Promise<SystemParameterResponse> {
    if (config.useMocks) return mockSettings.updateParameter(key, value);
    return http.put(`/parametros/${encodeURIComponent(key)}`, { value });
  },

  audit(filter: AuditFilter = {}): Promise<AuditLogResponse[]> {
    if (config.useMocks) return mockSettings.audit(filter);
    return http.get(
      '/auditoria' +
        toQuery({
          entidade: filter.entity?.trim(),
          entidadeId: filter.entityId?.trim(),
          inicio: filter.start,
          fim: filter.end,
        }),
    );
  },
};
