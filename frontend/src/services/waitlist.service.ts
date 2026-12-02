import { config } from '@/api/config';
import { http } from '@/api/http';
import { toQuery } from '@/lib/query';
import { mockWaitlist } from '@/mocks/waitlist.mock';
import type {
  AllocationSuggestionsResponse,
  WaitlistEnqueueRequest,
  WaitlistEntryResponse,
  WaitlistFilter,
  WaitlistPriorityRequest,
} from '@/types/api';

// RF06 — /fila. Sem status, a API devolve só as posições ativas (aguardando e reservado).
export const waitlistService = {
  list(filter: WaitlistFilter = {}): Promise<WaitlistEntryResponse[]> {
    if (config.useMocks) return mockWaitlist.list(filter);
    return http.get('/fila' + toQuery({ tipo: filter.type, status: filter.status }));
  },

  enqueue(req: WaitlistEnqueueRequest): Promise<WaitlistEntryResponse> {
    if (config.useMocks) return mockWaitlist.enqueue(req);
    return http.post('/fila', req);
  },

  setPriority(id: number, req: WaitlistPriorityRequest): Promise<WaitlistEntryResponse> {
    if (config.useMocks) return mockWaitlist.setPriority(id, req);
    return http.patch(`/fila/${id}/prioridade`, req);
  },

  clearPriority(id: number): Promise<WaitlistEntryResponse> {
    if (config.useMocks) return mockWaitlist.clearPriority(id);
    return http.delete(`/fila/${id}/prioridade`);
  },

  decline(id: number): Promise<WaitlistEntryResponse> {
    if (config.useMocks) return mockWaitlist.decline(id);
    return http.post(`/fila/${id}/recusa`);
  },

  remove(id: number, reason: string): Promise<WaitlistEntryResponse> {
    if (config.useMocks) return mockWaitlist.remove(id, reason);
    return http.patch(`/fila/${id}/remover`, { reason });
  },
};

// RF13 — o assistente só sugere a alocação (RN50); só Admin.
export const allocationAssistantService = {
  suggestions(): Promise<AllocationSuggestionsResponse> {
    if (config.useMocks) return mockWaitlist.suggestions();
    return http.get('/assistente/sugestoes-alocacao');
  },
};
