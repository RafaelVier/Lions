import { config } from '@/api/config';
import { http } from '@/api/http';
import { toQuery } from '@/lib/query';
import { mockEquipment } from '@/mocks/equipment.mock';
import type {
  DownloadedFile,
  EquipmentCreateRequest,
  EquipmentFilter,
  EquipmentHistoryResponse,
  EquipmentResponse,
  EquipmentScanResponse,
  EquipmentType,
  EquipmentTypeResponse,
  EquipmentTypeUpdateRequest,
  EquipmentUpdateRequest,
  WriteOffRequest,
} from '@/types/api';

// RF03/RF04 — /equipamentos e /tipos-equipamento.
export const equipmentService = {
  list(filter: EquipmentFilter = {}): Promise<EquipmentResponse[]> {
    if (config.useMocks) return mockEquipment.list(filter);
    return http.get(
      '/equipamentos' +
        toQuery({ status: filter.status, tipo: filter.type, condicao: filter.condition }),
    );
  },

  getById(id: number): Promise<EquipmentResponse> {
    if (config.useMocks) return mockEquipment.getById(id);
    return http.get(`/equipamentos/${id}`);
  },

  getByPatrimony(code: string): Promise<EquipmentResponse> {
    if (config.useMocks) return mockEquipment.getByPatrimony(code);
    return http.get(`/equipamentos/patrimonio/${encodeURIComponent(code.trim())}`);
  },

  // Leitura do QR Code (RN15): situação e operações possíveis ao perfil.
  scan(code: string): Promise<EquipmentScanResponse> {
    if (config.useMocks) return mockEquipment.scan(code);
    return http.get('/equipamentos/leitura' + toQuery({ codigo: code.trim() }));
  },

  history(id: number): Promise<EquipmentHistoryResponse> {
    if (config.useMocks) return mockEquipment.history(id);
    return http.get(`/equipamentos/${id}/historico`);
  },

  create(req: EquipmentCreateRequest): Promise<EquipmentResponse> {
    if (config.useMocks) return mockEquipment.create(req);
    return http.post('/equipamentos', req);
  },

  update(id: number, req: EquipmentUpdateRequest): Promise<EquipmentResponse> {
    if (config.useMocks) return mockEquipment.update(id, req);
    return http.put(`/equipamentos/${id}`, req);
  },

  writeOff(id: number, req: WriteOffRequest): Promise<EquipmentResponse> {
    if (config.useMocks) return mockEquipment.writeOff(id, req);
    return http.post(`/equipamentos/${id}/baixa`, req);
  },

  qrCode(id: number, size?: number): Promise<DownloadedFile> {
    if (config.useMocks) return mockEquipment.qrCode(id);
    return http.download(
      `/equipamentos/${id}/qrcode` + toQuery({ tamanho: size }),
      `qrcode-equipamento-${id}.png`,
    );
  },

  types(): Promise<EquipmentTypeResponse[]> {
    if (config.useMocks) return mockEquipment.types();
    return http.get('/tipos-equipamento');
  },

  updateType(code: EquipmentType, req: EquipmentTypeUpdateRequest): Promise<EquipmentTypeResponse> {
    if (config.useMocks) return mockEquipment.updateType(code, req);
    return http.put(`/tipos-equipamento/${code}`, req);
  },
};
