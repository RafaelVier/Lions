import type {
  CostType,
  EquipmentResponse,
  MaintenanceCostResponse,
  MaintenanceResponse,
  MaintenanceStatus,
  MaintenanceType,
} from '@/types/api';
import { COST_TYPE_LABEL, MAINTENANCE_STATUS_LABEL, MAINTENANCE_TYPE_LABEL } from '@/types/api';
import { isoDateFromToday, isoDateTimeFromToday } from '@/mocks/data/dates';

interface CostSeed {
  type: CostType;
  description: string;
  part?: string;
  amount: number;
  daysAgo: number;
}

interface MaintenanceSeed {
  equipmentId: number;
  type: MaintenanceType;
  status: MaintenanceStatus;
  entryDaysAgo: number;
  exitDaysAgo?: number;
  defect: string;
  technician: string;
  verdict?: string;
  originLoanId?: number;
  costs: CostSeed[];
}

// Datas de entrada batem com lastMaintenanceDate de mocks/data/equipment.ts.
const SEEDS: MaintenanceSeed[] = [
  {
    equipmentId: 5,
    type: 'CORRETIVA',
    status: 'EM_ANDAMENTO',
    entryDaysAgo: 6,
    defect: 'Freio com folga, não trava a roda esquerda.',
    technician: 'Oficina Rodas Medianeira',
    costs: [
      {
        type: 'PECA',
        description: 'Pastilha de freio',
        part: 'Pastilha de freio',
        amount: 45,
        daysAgo: 5,
      },
    ],
  },
  {
    equipmentId: 6,
    type: 'CORRETIVA',
    status: 'EM_ANDAMENTO',
    entryDaysAgo: 3,
    defect: 'Rodízio dianteiro quebrado.',
    technician: 'Oficina Rodas Medianeira',
    costs: [
      {
        type: 'PECA',
        description: 'Rodízio dianteiro 8"',
        part: 'Rodízio dianteiro',
        amount: 89.9,
        daysAgo: 2,
      },
      { type: 'SERVICO', description: 'Mão de obra', amount: 40, daysAgo: 2 },
    ],
  },
  {
    equipmentId: 13,
    type: 'CORRETIVA',
    status: 'EM_ANDAMENTO',
    entryDaysAgo: 2,
    defect: 'Trava das rodas não segura.',
    technician: 'João Bertoldo (voluntário serralheiro)',
    costs: [],
  },
  {
    equipmentId: 11,
    type: 'CORRETIVA',
    status: 'CONCLUIDA_APTO',
    entryDaysAgo: 35,
    exitDaysAgo: 30,
    defect: 'Assento trincado na devolução.',
    technician: 'João Bertoldo (voluntário serralheiro)',
    verdict: 'Reparo concluído; apto para empréstimo.',
    originLoanId: 9,
    costs: [
      { type: 'SERVICO', description: 'Solda e reforço do assento', amount: 60, daysAgo: 31 },
    ],
  },
  {
    equipmentId: 8,
    type: 'CORRETIVA',
    status: 'CONCLUIDA_INSERVIVEL',
    entryDaysAgo: 25,
    exitDaysAgo: 20,
    defect: 'Chassi trincado.',
    technician: 'Oficina Rodas Medianeira',
    verdict: 'Sem conserto viável.',
    costs: [{ type: 'SERVICO', description: 'Avaliação técnica', amount: 30, daysAgo: 21 }],
  },
  {
    equipmentId: 16,
    type: 'PREVENTIVA',
    status: 'CONCLUIDA_APTO',
    entryDaysAgo: 200,
    exitDaysAgo: 199,
    defect: 'Revisão preventiva anual.',
    technician: 'Oficina Rodas Medianeira',
    verdict: 'Revisado.',
    costs: [
      { type: 'SERVICO', description: 'Revisão geral', amount: 35, daysAgo: 199 },
      {
        type: 'PECA',
        description: 'Ponteiras de borracha',
        part: 'Ponteiras',
        amount: 18.5,
        daysAgo: 199,
      },
    ],
  },
  {
    equipmentId: 12,
    type: 'PREVENTIVA',
    status: 'CONCLUIDA_APTO',
    entryDaysAgo: 420,
    exitDaysAgo: 419,
    defect: 'Revisão preventiva anual.',
    technician: 'Oficina Rodas Medianeira',
    verdict: 'Revisado.',
    costs: [{ type: 'SERVICO', description: 'Revisão geral', amount: 25, daysAgo: 419 }],
  },
];

export function createSeedMaintenances(
  equipment: EquipmentResponse[],
  today: Date = new Date(),
): MaintenanceResponse[] {
  let costId = 0;
  return SEEDS.map((seed, index) => {
    const e = equipment.find((x) => x.id === seed.equipmentId);
    const costs: MaintenanceCostResponse[] = seed.costs.map((c) => ({
      id: ++costId,
      type: c.type,
      typeDescription: COST_TYPE_LABEL[c.type],
      description: c.description,
      partReplaced: c.part ?? null,
      amount: c.amount,
      adjustment: false,
      adjustmentReason: null,
      registeredBy: 'operador',
      registeredAt: isoDateTimeFromToday(-c.daysAgo, '11:30:00', today),
    }));
    const createdAt = isoDateTimeFromToday(-seed.entryDaysAgo, '09:15:00', today);
    return {
      id: index + 1,
      equipmentId: seed.equipmentId,
      patrimonyNumber: e?.patrimonyNumber ?? null,
      equipmentType: e?.type ?? null,
      equipmentTypeDescription: e?.typeDescription ?? null,
      type: seed.type,
      typeDescription: MAINTENANCE_TYPE_LABEL[seed.type],
      status: seed.status,
      statusDescription: MAINTENANCE_STATUS_LABEL[seed.status],
      entryDate: isoDateFromToday(-seed.entryDaysAgo, today),
      exitDate: seed.exitDaysAgo === undefined ? null : isoDateFromToday(-seed.exitDaysAgo, today),
      defectDescription: seed.defect,
      technicalResponsible: seed.technician,
      verdictNotes: seed.verdict ?? null,
      originLoanId: seed.originLoanId ?? null,
      openedBy: seed.originLoanId ? 'sistema' : 'operador',
      closedBy: seed.exitDaysAgo === undefined ? null : 'admin',
      costs,
      totalCost: Math.round(costs.reduce((sum, c) => sum + c.amount, 0) * 100) / 100,
      createdAt,
      updatedAt: createdAt,
    };
  });
}
