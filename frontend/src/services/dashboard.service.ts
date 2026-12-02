import { config } from '@/api/config';
import { http } from '@/api/http';
import { toQuery } from '@/lib/query';
import { mockDashboard } from '@/mocks/dashboard.mock';
import type {
  DashboardFilter,
  DashboardResponse,
  DownloadedFile,
  ReportRequest,
} from '@/types/api';

// RF15 — GET /dashboard.
export const dashboardService = {
  get(filter: DashboardFilter = {}): Promise<DashboardResponse> {
    if (config.useMocks) return mockDashboard.get(filter);
    return http.get(
      '/dashboard' + toQuery({ inicio: filter.start, fim: filter.end, tipo: filter.type }),
    );
  },
};

// RF11 — GET /relatorios/{tipo}: arquivo CSV (UTF-8 com BOM, ";") ou PDF.
export const reportService = {
  download(req: ReportRequest): Promise<DownloadedFile> {
    if (config.useMocks) return mockDashboard.report(req);
    const extension = req.format === 'PDF' ? 'pdf' : 'csv';
    return http.download(
      `/relatorios/${req.type}` +
        toQuery({
          formato: req.format,
          inicio: req.start,
          fim: req.end,
          tipoEquipamento: req.equipmentType,
        }),
      `relatorio-${req.type.toLowerCase()}.${extension}`,
      // relatórios grandes demoram mais que as chamadas comuns
      { timeoutMs: 60_000 },
    );
  },
};
