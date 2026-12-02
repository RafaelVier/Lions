import { config } from '@/api/config';
import { http } from '@/api/http';
import { toQuery } from '@/lib/query';
import { mockMaintenances } from '@/mocks/maintenance.mock';
import type {
  MaintenanceCloseRequest,
  MaintenanceCostRequest,
  MaintenanceCreateRequest,
  MaintenanceFilter,
  MaintenanceResponse,
  MaintenanceUpdateRequest,
  PreventiveMaintenanceDue,
} from '@/types/api';

// RF08 — /manutencoes.
export const maintenanceService = {
  list(filter: MaintenanceFilter = {}): Promise<MaintenanceResponse[]> {
    if (config.useMocks) return mockMaintenances.list(filter);
    return http.get(
      '/manutencoes' +
        toQuery({ status: filter.status, equipamentoId: filter.equipmentId, tipo: filter.type }),
    );
  },

  get(id: number): Promise<MaintenanceResponse> {
    if (config.useMocks) return mockMaintenances.get(id);
    return http.get(`/manutencoes/${id}`);
  },

  open(req: MaintenanceCreateRequest): Promise<MaintenanceResponse> {
    if (config.useMocks) return mockMaintenances.open(req);
    return http.post('/manutencoes', req);
  },

  update(id: number, req: MaintenanceUpdateRequest): Promise<MaintenanceResponse> {
    if (config.useMocks) return mockMaintenances.update(id, req);
    return http.put(`/manutencoes/${id}`, req);
  },

  addCost(id: number, req: MaintenanceCostRequest): Promise<MaintenanceResponse> {
    if (config.useMocks) return mockMaintenances.addCost(id, req);
    return http.post(`/manutencoes/${id}/custos`, req);
  },

  close(id: number, req: MaintenanceCloseRequest): Promise<MaintenanceResponse> {
    if (config.useMocks) return mockMaintenances.close(id, req);
    return http.post(`/manutencoes/${id}/encerrar`, req);
  },

  preventiveDue(): Promise<PreventiveMaintenanceDue[]> {
    if (config.useMocks) return mockMaintenances.preventiveDue();
    return http.get('/manutencoes/preventivas-pendentes');
  },
};
