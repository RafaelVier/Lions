import { config } from '@/api/config';
import { http } from '@/api/http';
import { onlyDigits } from '@/lib/cpf';
import { toQuery } from '@/lib/query';
import { mockBeneficiaries, mockOccurrences } from '@/mocks/beneficiary.mock';
import type {
  BeneficiaryFilter,
  BeneficiaryHistoryResponse,
  BeneficiaryRequest,
  BeneficiaryResponse,
  BeneficiaryRestriction,
  BeneficiarySummaryResponse,
  CepAddressResponse,
  ConsentRequest,
  OccurrenceFilter,
  OccurrenceResponse,
} from '@/types/api';

// RF02/RF09 — /beneficiarios.
export const beneficiaryService = {
  list(filter: BeneficiaryFilter = {}): Promise<BeneficiarySummaryResponse[]> {
    if (config.useMocks) return mockBeneficiaries.list(filter);
    return http.get(
      '/beneficiarios' +
        toQuery({
          nome: filter.name?.trim(),
          documento: filter.document?.trim(),
          ativo: filter.active,
        }),
    );
  },

  get(id: number): Promise<BeneficiaryResponse> {
    if (config.useMocks) return mockBeneficiaries.get(id);
    return http.get(`/beneficiarios/${id}`);
  },

  create(req: BeneficiaryRequest): Promise<BeneficiaryResponse> {
    if (config.useMocks) return mockBeneficiaries.create(req);
    return http.post('/beneficiarios', req);
  },

  update(id: number, req: BeneficiaryRequest): Promise<BeneficiaryResponse> {
    if (config.useMocks) return mockBeneficiaries.update(id, req);
    return http.put(`/beneficiarios/${id}`, req);
  },

  updateConsent(id: number, req: ConsentRequest): Promise<BeneficiaryResponse> {
    if (config.useMocks) return mockBeneficiaries.updateConsent(id, req);
    return http.put(`/beneficiarios/${id}/consentimento`, req);
  },

  inactivate(id: number, reason: string): Promise<BeneficiaryResponse> {
    if (config.useMocks) return mockBeneficiaries.inactivate(id, reason);
    return http.patch(`/beneficiarios/${id}/inativar`, { reason });
  },

  reactivate(id: number): Promise<BeneficiaryResponse> {
    if (config.useMocks) return mockBeneficiaries.reactivate(id);
    return http.patch(`/beneficiarios/${id}/reativar`);
  },

  // RN59 (LGPD): apaga os dados pessoais e mantém o histórico.
  anonymize(id: number): Promise<BeneficiaryResponse> {
    if (config.useMocks) return mockBeneficiaries.anonymize(id);
    return http.post(`/beneficiarios/${id}/anonimizar`);
  },

  history(id: number): Promise<BeneficiaryHistoryResponse> {
    if (config.useMocks) return mockBeneficiaries.history(id);
    return http.get(`/beneficiarios/${id}/historico`);
  },

  restriction(id: number): Promise<BeneficiaryRestriction> {
    if (config.useMocks) return mockBeneficiaries.restriction(id);
    return http.get(`/beneficiarios/${id}/situacao`);
  },

  cep(cep: string): Promise<CepAddressResponse> {
    if (config.useMocks) return mockBeneficiaries.cep(cep);
    return http.get(`/cep/${onlyDigits(cep)}`);
  },
};

// Ocorrências (dano e inadimplência) — /ocorrencias.
export const occurrenceService = {
  list(filter: OccurrenceFilter = {}): Promise<OccurrenceResponse[]> {
    if (config.useMocks) return mockOccurrences.list(filter);
    return http.get(
      '/ocorrencias' +
        toQuery({ beneficiarioId: filter.beneficiaryId, status: filter.status, tipo: filter.type }),
    );
  },

  resolve(id: number, note: string): Promise<OccurrenceResponse> {
    if (config.useMocks) return mockOccurrences.resolve(id, note);
    return http.patch(`/ocorrencias/${id}/resolver`, { note });
  },
};
