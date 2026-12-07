import { config } from '@/api/config';
import { http } from '@/api/http';
import { toQuery } from '@/lib/query';
import { mockLoans, mockOrders } from '@/mocks/loan.mock';
import type {
  AdjustmentRequest,
  AdjustmentResponse,
  DigitalSignatureRequest,
  DownloadedFile,
  LoanCreateRequest,
  LoanFilter,
  LoanOrderApprovalRequest,
  LoanOrderDecisionResponse,
  LoanOrderResponse,
  LoanResponse,
  LoanReturnRequest,
  OrderFilter,
} from '@/types/api';

// RF05/RF07/RF10 — /emprestimos.
export const loanService = {
  list(filter: LoanFilter = {}): Promise<LoanResponse[]> {
    if (config.useMocks) return mockLoans.list(filter);
    return http.get(
      '/emprestimos' +
        toQuery({
          status: filter.status,
          beneficiarioId: filter.beneficiaryId,
          equipamentoId: filter.equipmentId,
          inicio: filter.start,
          fim: filter.end,
          tipo: filter.type,
        }),
    );
  },

  get(id: number): Promise<LoanResponse> {
    if (config.useMocks) return mockLoans.get(id);
    return http.get(`/emprestimos/${id}`);
  },

  create(req: LoanCreateRequest): Promise<LoanResponse> {
    if (config.useMocks) return mockLoans.create(req);
    return http.post('/emprestimos', req);
  },

  // Termo de responsabilidade em PDF (RF07).
  term(id: number): Promise<DownloadedFile> {
    if (config.useMocks) return mockLoans.term(id);
    return http.download(`/emprestimos/${id}/termo`, `termo-emprestimo-${id}.pdf`);
  },

  signedTerm(id: number): Promise<DownloadedFile> {
    if (config.useMocks) return mockLoans.signedTerm(id);
    return http.download(`/emprestimos/${id}/termo-assinado`, `termo-assinado-${id}`);
  },

  signDigital(id: number, req: DigitalSignatureRequest): Promise<LoanResponse> {
    if (config.useMocks) return mockLoans.signDigital(id, req);
    return http.post(`/emprestimos/${id}/assinatura-digital`, req);
  },

  // Termo assinado digitalizado (PDF/JPG/PNG até 10 MB).
  signPhysical(id: number, file: File, signerName: string | null): Promise<LoanResponse> {
    if (config.useMocks) return mockLoans.signPhysical(id, file, signerName);
    const form = new FormData();
    form.append('file', file);
    if (signerName) form.append('signerName', signerName);
    return http.postForm(`/emprestimos/${id}/assinatura-fisica`, form);
  },

  renew(id: number): Promise<LoanResponse> {
    if (config.useMocks) return mockLoans.renew(id);
    return http.post(`/emprestimos/${id}/renovacao`);
  },

  registerReturn(id: number, req: LoanReturnRequest): Promise<LoanResponse> {
    if (config.useMocks) return mockLoans.registerReturn(id, req);
    return http.post(`/emprestimos/${id}/devolucao`, req);
  },

  cancel(id: number, reason: string): Promise<LoanResponse> {
    if (config.useMocks) return mockLoans.cancel(id, reason);
    return http.post(`/emprestimos/${id}/cancelamento`, { reason });
  },

  addAdjustment(id: number, req: AdjustmentRequest): Promise<AdjustmentResponse> {
    if (config.useMocks) return mockLoans.addAdjustment(id, req);
    return http.post(`/emprestimos/${id}/ajustes`, req);
  },
};

// Solicitações de empréstimo — /pedidos.
export const orderService = {
  list(filter: OrderFilter = {}): Promise<LoanOrderResponse[]> {
    if (config.useMocks) return mockOrders.list(filter);
    return http.get(
      '/pedidos' +
        toQuery({ status: filter.status, tipo: filter.type, beneficiarioId: filter.beneficiaryId }),
    );
  },

  approve(id: number, req: LoanOrderApprovalRequest): Promise<LoanOrderDecisionResponse> {
    if (config.useMocks) return mockOrders.approve(id, req);
    return http.post(`/pedidos/${id}/aprovar`, req);
  },

  reject(id: number, reason: string): Promise<LoanOrderResponse> {
    if (config.useMocks) return mockOrders.reject(id, reason);
    return http.post(`/pedidos/${id}/rejeitar`, { reason });
  },

  sendToWaitlist(id: number): Promise<LoanOrderDecisionResponse> {
    if (config.useMocks) return mockOrders.sendToWaitlist(id);
    return http.post(`/pedidos/${id}/fila`);
  },

  cancel(id: number, reason: string): Promise<LoanOrderResponse> {
    if (config.useMocks) return mockOrders.cancel(id, reason);
    return http.post(`/pedidos/${id}/cancelar`, { reason });
  },
};
