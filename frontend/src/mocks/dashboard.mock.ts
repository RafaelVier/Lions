import { formatCurrency, formatDate, maskCpf } from '@/lib/format';
import { mockDelay } from '@/mocks/delay';
import { buildCsv, buildPdf } from '@/mocks/files';
import {
  ANY_ROLE,
  addDays,
  audit,
  businessError,
  currentRole,
  isOpenLoan,
  localDate,
  localDateTime,
  param,
  requireRole,
  syncLoan,
} from '@/mocks/rules';
import { mockDb } from '@/mocks/store';
import type {
  DashboardFilter,
  DashboardResponse,
  DownloadedFile,
  EquipmentResponse,
  EquipmentType,
  ReportRequest,
} from '@/types/api';
import {
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_LABEL,
  LOAN_STATUS_LABEL,
  MAINTENANCE_STATUS_LABEL,
  MAINTENANCE_TYPE_LABEL,
  REPORT_TYPE_LABEL,
} from '@/types/api';

// RN45: sem período, os últimos N dias (report.default-period-days).
function resolvePeriod(start?: string, end?: string): { start: string; end: string } {
  const today = localDate();
  const resolvedEnd = end || today;
  const resolvedStart = start || addDays(resolvedEnd, -param('report.default-period-days'));
  if (resolvedStart > resolvedEnd) throw businessError('A data inicial deve ser anterior à final.');
  return { start: resolvedStart, end: resolvedEnd };
}

function rate(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part * 1000) / total) / 10;
}

function occupancyOf(equipment: EquipmentResponse[]) {
  const count = (status: EquipmentResponse['status']) =>
    equipment.filter((e) => e.status === status).length;
  const writtenOff = count('BAIXADO');
  const active = equipment.length - writtenOff;
  const loaned = count('EMPRESTADO');
  return {
    activeEquipments: active,
    available: count('DISPONIVEL'),
    reserved: count('RESERVADO'),
    loaned,
    inMaintenance: count('EM_MANUTENCAO'),
    writtenOff,
    occupancyRate: rate(loaned, active),
  };
}

function inPeriod(
  date: string | null | undefined,
  period: { start: string; end: string },
): boolean {
  const day = (date ?? '').slice(0, 10);
  return day !== '' && day >= period.start && day <= period.end;
}

function costInPeriod(type: EquipmentType | null, period: { start: string; end: string }): number {
  const total = mockDb.maintenances
    .filter((m) => !type || m.equipmentType === type)
    .flatMap((m) => m.costs)
    .filter((c) => inPeriod(c.registeredAt, period))
    .reduce((sum, c) => sum + c.amount, 0);
  return Math.round(total * 100) / 100;
}

// RN43: perfil Consulta recebe nome, CPF e telefone mascarados.
function maskName(name: string | null): string {
  return (name ?? '')
    .split(' ')
    .filter(Boolean)
    .map((part) => `${part[0]}***`)
    .join(' ');
}

function maskPhone(phone: string | null): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 4 ? `(**) *****-${digits.slice(-4)}` : '';
}

type Row = (string | number | null)[];

function reportRows(
  req: ReportRequest,
  period: { start: string; end: string },
  hidden: boolean,
): { header: string[]; rows: Row[] } {
  const typeFilter = (type: EquipmentType | null) =>
    !req.equipmentType || type === req.equipmentType;
  const name = (n: string | null) => (hidden ? maskName(n) : (n ?? ''));
  switch (req.type) {
    case 'INVENTARIO':
      return {
        header: [
          'Patrimônio',
          'Tipo',
          'Tamanho',
          'Ano',
          'Condição',
          'Status',
          'Última manutenção',
          'Ciclos',
        ],
        rows: mockDb.equipment
          .filter((e) => typeFilter(e.type))
          .map((e) => [
            e.patrimonyNumber,
            e.typeDescription,
            e.size,
            e.manufactureYear,
            e.conditionDescription,
            e.statusDescription,
            formatDate(e.lastMaintenanceDate),
            e.loanCyclesSinceMaintenance,
          ]),
      };
    case 'EMPRESTIMOS':
      return {
        header: [
          'Nº',
          'Beneficiário',
          'Patrimônio',
          'Tipo',
          'Retirada',
          'Devolução prevista',
          'Devolvido em',
          'Status',
          'Renovações',
        ],
        rows: mockDb.loans
          .filter((l) => typeFilter(l.equipmentType) && inPeriod(l.loanDate, period))
          .map((l) => {
            syncLoan(l);
            return [
              l.id,
              name(l.beneficiaryName),
              l.patrimonyNumber,
              l.equipmentTypeDescription,
              formatDate(l.loanDate),
              formatDate(l.expectedReturnDate),
              formatDate(l.returnInfo?.returnDate),
              LOAN_STATUS_LABEL[l.status],
              l.renewalCount,
            ];
          }),
      };
    case 'ASSISTIDOS':
      return {
        header: ['Nome', 'CPF', 'Telefone', 'Cidade/UF', 'Situação', 'Empréstimos', 'Em aberto'],
        rows: mockDb.beneficiaries.map((b) => {
          const loans = mockDb.loans.filter(
            (l) => l.beneficiaryId === b.id && typeFilter(l.equipmentType),
          );
          return [
            name(b.fullName),
            hidden ? maskCpf(b.cpf) : (b.cpf ?? ''),
            hidden ? maskPhone(b.phone) : (b.phone ?? ''),
            b.city ? `${b.city}/${b.state ?? ''}` : '',
            b.anonymized ? 'Anonimizado' : b.active ? 'Ativo' : 'Inativo',
            loans.length,
            loans.filter(isOpenLoan).length,
          ];
        }),
      };
    case 'MANUTENCOES':
      return {
        header: [
          'Nº',
          'Patrimônio',
          'Tipo de equipamento',
          'Manutenção',
          'Entrada',
          'Saída',
          'Status',
          'Responsável',
          'Custo total',
        ],
        rows: mockDb.maintenances
          .filter((m) => typeFilter(m.equipmentType) && inPeriod(m.entryDate, period))
          .map((m) => [
            m.id,
            m.patrimonyNumber,
            m.equipmentTypeDescription,
            MAINTENANCE_TYPE_LABEL[m.type],
            formatDate(m.entryDate),
            formatDate(m.exitDate),
            MAINTENANCE_STATUS_LABEL[m.status],
            m.technicalResponsible,
            formatCurrency(m.totalCost),
          ]),
      };
  }
}

export const mockDashboard = {
  async get(filter: DashboardFilter = {}): Promise<DashboardResponse> {
    await mockDelay();
    requireRole(ANY_ROLE);
    const period = resolvePeriod(filter.start, filter.end);
    const type = filter.type ?? null;
    const hidden = currentRole() === 'ROLE_VIEWER';
    mockDb.loans.forEach(syncLoan);
    const equipment = mockDb.equipment.filter((e) => !type || e.type === type);
    const loans = mockDb.loans.filter((l) => !type || l.equipmentType === type);
    const overdue = loans.filter(
      (l) => (l.status === 'ATIVO' || l.status === 'ATRASADO') && l.overdue,
    );
    const activeWaitlist = mockDb.waitlist.filter(
      (w) =>
        (!type || w.equipmentType === type) &&
        (w.status === 'AGUARDANDO' || w.status === 'RESERVADO'),
    );
    const loansInPeriod = loans.filter((l) => inPeriod(l.loanDate, period));

    const byType = EQUIPMENT_TYPES.filter((t) => !type || t === type).map((t) => {
      const occ = occupancyOf(mockDb.equipment.filter((e) => e.type === t));
      return {
        type: t,
        description: EQUIPMENT_TYPE_LABEL[t],
        activeEquipments: occ.activeEquipments,
        loaned: occ.loaned,
        occupancyRate: occ.occupancyRate,
        overdueLoans: overdue.filter((l) => l.equipmentType === t).length,
        waiting: activeWaitlist.filter((w) => w.equipmentType === t && w.status === 'AGUARDANDO')
          .length,
        maintenanceCost: costInPeriod(t, period),
        loans: loansInPeriod.filter((l) => l.equipmentType === t).length,
      };
    });

    return {
      start: period.start,
      end: period.end,
      equipmentType: type,
      generatedAt: localDateTime(),
      personalDataHidden: hidden,
      occupancy: occupancyOf(equipment),
      overdueLoans: overdue.length,
      waitlist: {
        waiting: activeWaitlist.filter((w) => w.status === 'AGUARDANDO').length,
        reserved: activeWaitlist.filter((w) => w.status === 'RESERVADO').length,
      },
      maintenanceCost: costInPeriod(type, period),
      loanVolume: {
        loans: loansInPeriod.length,
        canceled: loansInPeriod.filter((l) => l.status === 'CANCELADO').length,
        returns: loans.filter((l) => inPeriod(l.returnInfo?.returnDate, period)).length,
        openLoans: loans.filter(isOpenLoan).length,
      },
      byType,
      overdueItems: hidden
        ? null
        : overdue
            .sort((a, b) => b.daysOverdue - a.daysOverdue)
            .map((l) => ({
              loanId: l.id,
              beneficiaryName: l.beneficiaryName,
              patrimonyNumber: l.patrimonyNumber ?? '',
              type: l.equipmentType ?? 'OUTROS',
              expectedReturnDate: l.expectedReturnDate,
              daysOverdue: l.daysOverdue,
            })),
    };
  },

  async report(req: ReportRequest): Promise<DownloadedFile> {
    await mockDelay();
    requireRole(ANY_ROLE);
    const period = resolvePeriod(req.start, req.end);
    const hidden = currentRole() === 'ROLE_VIEWER';
    const { header, rows } = reportRows(req, period, hidden);
    const stamp = localDate().replace(/-/g, '');
    const base = `relatorio-${req.type.toLowerCase()}-${stamp}`;
    audit(
      'Report',
      null,
      'EXPORT',
      { type: req.type, format: req.format, rows: rows.length },
      'RN44',
    );
    if (req.format === 'CSV') return { blob: buildCsv(header, rows), fileName: `${base}.csv` };
    const transactional = req.type === 'EMPRESTIMOS' || req.type === 'MANUTENCOES';
    const lines = [
      `Gerado em ${formatDate(localDate())}${transactional ? ` — período ${formatDate(period.start)} a ${formatDate(period.end)}` : ''}`,
      req.equipmentType ? `Tipo de equipamento: ${EQUIPMENT_TYPE_LABEL[req.equipmentType]}` : '',
      hidden ? 'Dados pessoais mascarados (LGPD).' : '',
      `${rows.length} registro(s)`,
      '',
      header.join(' | '),
      ...rows.map((row) => row.map((cell) => cell ?? '').join(' | ')),
    ].filter((line, index) => index > 2 || line !== '');
    return {
      blob: buildPdf(`Relatório de ${REPORT_TYPE_LABEL[req.type]} — Lions Clube Medianeira`, lines),
      fileName: `${base}.pdf`,
    };
  },
};
