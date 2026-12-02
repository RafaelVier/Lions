import type {
  EquipmentCondition,
  EquipmentResponse,
  EquipmentStatus,
  EquipmentType,
} from '@/types/api';
import {
  EQUIPMENT_CONDITION_LABEL,
  EQUIPMENT_STATUS_LABEL,
  EQUIPMENT_TYPE_LABEL,
} from '@/types/api';
import { isoDateFromToday, isoDateTimeFromToday } from '@/mocks/data/dates';

const TYPE_CODE: Record<EquipmentType, string> = {
  CADEIRA_DE_RODAS: 'CR',
  CADEIRA_DE_BANHO: 'CB',
  ANDADOR: 'AN',
  MULETAS: 'MU',
  OUTROS: 'OU',
};

interface EquipmentSeed {
  type: EquipmentType;
  size: string | null;
  condition: EquipmentCondition;
  status: EquipmentStatus;
  notes: string | null;
  // beneficiário da fila com a reserva (só RESERVADO; ver mocks/data/waitlist.ts)
  reservedFor?: number;
  // última manutenção, em dias atrás (ver mocks/data/maintenances.ts)
  maintenanceDaysAgo?: number;
  cycles?: number;
}

// 24 itens: 8 emprestados (um por empréstimo ativo/atrasado), o resto nos demais status.
// Nenhuma cadeira de rodas está disponível: é o tipo com gente aguardando na fila (RN32).
const SEEDS: EquipmentSeed[] = [
  { type: 'CADEIRA_DE_RODAS', size: 'M', condition: 'BOM', status: 'EMPRESTADO', notes: null },
  { type: 'CADEIRA_DE_RODAS', size: 'G', condition: 'BOM', status: 'EMPRESTADO', notes: null },
  {
    type: 'CADEIRA_DE_RODAS',
    size: 'M',
    condition: 'REGULAR',
    status: 'EMPRESTADO',
    notes: 'Pneu traseiro com desgaste.',
  },
  {
    type: 'CADEIRA_DE_RODAS',
    size: 'P',
    condition: 'BOM',
    status: 'RESERVADO',
    notes: null,
    reservedFor: 11,
  },
  {
    type: 'CADEIRA_DE_RODAS',
    size: 'M',
    condition: 'REGULAR',
    status: 'EM_MANUTENCAO',
    notes: 'Freio com folga.',
    maintenanceDaysAgo: 6,
  },
  {
    type: 'CADEIRA_DE_RODAS',
    size: 'G',
    condition: 'REGULAR',
    status: 'EM_MANUTENCAO',
    notes: 'Troca de rodízio dianteiro.',
    maintenanceDaysAgo: 3,
  },
  {
    type: 'CADEIRA_DE_RODAS',
    size: 'M',
    condition: 'BOM',
    status: 'RESERVADO',
    notes: null,
    reservedFor: 12,
  },
  {
    type: 'CADEIRA_DE_RODAS',
    size: 'M',
    condition: 'RUIM',
    status: 'BAIXADO',
    notes: null,
    maintenanceDaysAgo: 25,
  },
  { type: 'CADEIRA_DE_BANHO', size: 'M', condition: 'BOM', status: 'EMPRESTADO', notes: null },
  { type: 'CADEIRA_DE_BANHO', size: 'G', condition: 'BOM', status: 'EMPRESTADO', notes: null },
  {
    type: 'CADEIRA_DE_BANHO',
    size: 'M',
    condition: 'BOM',
    status: 'DISPONIVEL',
    notes: 'Assento soldado após avaria.',
    maintenanceDaysAgo: 35,
  },
  {
    type: 'CADEIRA_DE_BANHO',
    size: 'M',
    condition: 'REGULAR',
    status: 'DISPONIVEL',
    notes: null,
    maintenanceDaysAgo: 420,
    cycles: 6,
  },
  {
    type: 'CADEIRA_DE_BANHO',
    size: 'P',
    condition: 'RUIM',
    status: 'EM_MANUTENCAO',
    notes: 'Reparo na trava das rodas.',
    maintenanceDaysAgo: 2,
  },
  { type: 'ANDADOR', size: null, condition: 'BOM', status: 'EMPRESTADO', notes: null },
  { type: 'ANDADOR', size: null, condition: 'BOM', status: 'EMPRESTADO', notes: null },
  {
    type: 'ANDADOR',
    size: null,
    condition: 'REGULAR',
    status: 'DISPONIVEL',
    notes: null,
    maintenanceDaysAgo: 200,
    cycles: 11,
  },
  { type: 'ANDADOR', size: null, condition: 'BOM', status: 'DISPONIVEL', notes: null },
  { type: 'ANDADOR', size: null, condition: 'BOM', status: 'DISPONIVEL', notes: null },
  { type: 'MULETAS', size: 'M', condition: 'BOM', status: 'EMPRESTADO', notes: 'Par completo.' },
  { type: 'MULETAS', size: 'G', condition: 'BOM', status: 'DISPONIVEL', notes: 'Par completo.' },
  { type: 'MULETAS', size: 'P', condition: 'RUIM', status: 'BAIXADO', notes: null },
  {
    type: 'OUTROS',
    size: null,
    condition: 'BOM',
    status: 'DISPONIVEL',
    notes: 'Cama hospitalar articulada.',
  },
  {
    type: 'OUTROS',
    size: null,
    condition: 'BOM',
    status: 'DISPONIVEL',
    notes: 'Colchão pneumático.',
  },
  {
    type: 'OUTROS',
    size: null,
    condition: 'BOM',
    status: 'RESERVADO',
    notes: 'Elevador de transferência.',
    reservedFor: 13,
  },
];

export function createSeedEquipment(today: Date = new Date()): EquipmentResponse[] {
  const counters: Partial<Record<EquipmentType, number>> = {};
  return SEEDS.map((seed, index) => {
    const sequence = (counters[seed.type] ?? 0) + 1;
    counters[seed.type] = sequence;
    const createdAt = isoDateTimeFromToday(-400 + index * 5, '09:00:00', today);
    const writtenOff = seed.status === 'BAIXADO';
    return {
      id: index + 1,
      patrimonyNumber: `LCM-${TYPE_CODE[seed.type]}-${String(sequence).padStart(4, '0')}`,
      type: seed.type,
      typeDescription: EQUIPMENT_TYPE_LABEL[seed.type],
      size: seed.size,
      manufactureYear: 2018 + (index % 6),
      specifications:
        seed.type === 'CADEIRA_DE_RODAS'
          ? [
              { name: 'Largura do assento', value: seed.size === 'G' ? '50 cm' : '44 cm' },
              { name: 'Peso suportado', value: '120 kg' },
            ]
          : [],
      condition: seed.condition,
      conditionDescription: EQUIPMENT_CONDITION_LABEL[seed.condition],
      status: seed.status,
      statusDescription: EQUIPMENT_STATUS_LABEL[seed.status],
      notes: seed.notes,
      photoUrl: null,
      reservedForBeneficiaryId: seed.status === 'RESERVADO' ? (seed.reservedFor ?? null) : null,
      writeOffReason: writtenOff ? 'INSERVIVEL' : null,
      writeOffNotes: writtenOff ? 'Estrutura comprometida, sem conserto viável.' : null,
      writeOffDate: writtenOff ? isoDateFromToday(-20, today) : null,
      writeOffBy: writtenOff ? 'admin' : null,
      lastMaintenanceDate:
        seed.maintenanceDaysAgo === undefined
          ? null
          : isoDateFromToday(-seed.maintenanceDaysAgo, today),
      loanCyclesSinceMaintenance: seed.cycles ?? (seed.status === 'EMPRESTADO' ? 2 : 0),
      version: 0,
      createdAt,
      updatedAt: createdAt,
    };
  });
}
