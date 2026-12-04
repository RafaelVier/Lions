import type {
  BeneficiaryResponse,
  EquipmentResponse,
  EquipmentType,
  LoanOrderResponse,
  OrderStatus,
  PriorityReason,
  WaitlistEntryResponse,
  WaitlistStatus,
} from '@/types/api';
import { EQUIPMENT_TYPE_LABEL, ORDER_STATUS_LABEL, WAITLIST_STATUS_LABEL } from '@/types/api';
import { isoDateTimeFromToday } from '@/mocks/data/dates';

interface WaitlistSeed {
  beneficiaryId: number;
  type: EquipmentType;
  status: WaitlistStatus;
  queuedDaysAgo: number;
  orderId?: number;
  equipmentId?: number; // reserva (RESERVADO)
  reservedAt?: [number, string]; // [dias, hora]
  priority?: { reason: PriorityReason; justification: string };
  closedDaysAgo?: number;
  removedReason?: string;
}

// As reservas batem com os equipamentos RESERVADO de mocks/data/equipment.ts.
const WAITLIST: WaitlistSeed[] = [
  {
    beneficiaryId: 11,
    type: 'CADEIRA_DE_RODAS',
    status: 'RESERVADO',
    queuedDaysAgo: 20,
    equipmentId: 4,
    reservedAt: [0, '08:00:00'],
  },
  {
    beneficiaryId: 12,
    type: 'CADEIRA_DE_RODAS',
    status: 'RESERVADO',
    queuedDaysAgo: 18,
    equipmentId: 7,
    reservedAt: [-1, '14:00:00'],
  },
  {
    beneficiaryId: 13,
    type: 'OUTROS',
    status: 'RESERVADO',
    queuedDaysAgo: 4,
    equipmentId: 24,
    reservedAt: [-1, '09:30:00'],
  },
  {
    beneficiaryId: 14,
    type: 'CADEIRA_DE_RODAS',
    status: 'AGUARDANDO',
    queuedDaysAgo: 12,
    orderId: 3,
  },
  {
    beneficiaryId: 15,
    type: 'CADEIRA_DE_RODAS',
    status: 'AGUARDANDO',
    queuedDaysAgo: 5,
    priority: {
      reason: 'URGENCIA_SAUDE',
      justification: 'Alta hospitalar recente após AVC, sem condições de caminhar.',
    },
  },
  {
    beneficiaryId: 4,
    type: 'CADEIRA_DE_BANHO',
    status: 'ATENDIDO',
    queuedDaysAgo: 40,
    closedDaysAgo: 25,
  },
  {
    beneficiaryId: 17,
    type: 'ANDADOR',
    status: 'REMOVIDO',
    queuedDaysAgo: 30,
    closedDaysAgo: 15,
    removedReason: 'Removido automaticamente: Beneficiário inativo.',
  },
];

const RESERVATION_HOURS = 48;

function plusHours(dateTime: string, hours: number): string {
  const [date, time] = dateTime.split('T');
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm, ss] = time.split(':').map(Number);
  const result = new Date(y, m - 1, d, hh + hours, mm, ss);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${result.getFullYear()}-${pad(result.getMonth() + 1)}-${pad(result.getDate())}` +
    `T${pad(result.getHours())}:${pad(result.getMinutes())}:${pad(result.getSeconds())}`
  );
}

export function createSeedWaitlist(
  beneficiaries: BeneficiaryResponse[],
  equipment: EquipmentResponse[],
  today: Date = new Date(),
): WaitlistEntryResponse[] {
  return WAITLIST.map((seed, index) => {
    const beneficiary = beneficiaries.find((b) => b.id === seed.beneficiaryId);
    const reserved = equipment.find((e) => e.id === seed.equipmentId);
    const queuedAt = isoDateTimeFromToday(-seed.queuedDaysAgo, '11:00:00', today);
    const reservedAt = seed.reservedAt
      ? isoDateTimeFromToday(seed.reservedAt[0], seed.reservedAt[1], today)
      : null;
    const closedAt =
      seed.closedDaysAgo === undefined
        ? null
        : isoDateTimeFromToday(-seed.closedDaysAgo, '15:00:00', today);
    return {
      id: index + 1,
      beneficiaryId: seed.beneficiaryId,
      beneficiaryName: beneficiary?.fullName ?? null,
      equipmentType: seed.type,
      equipmentTypeDescription: EQUIPMENT_TYPE_LABEL[seed.type],
      orderId: seed.orderId ?? null,
      status: seed.status,
      statusDescription: WAITLIST_STATUS_LABEL[seed.status],
      position: null,
      queuedAt,
      originalRequestedAt: queuedAt,
      priority: seed.priority !== undefined,
      priorityReason: seed.priority?.reason ?? null,
      priorityJustification: seed.priority?.justification ?? null,
      priorityAuthorizedBy: seed.priority ? 'admin' : null,
      beneficiaryPhone: beneficiary?.phone ?? null,
      reservedEquipmentId: reserved?.id ?? null,
      reservedPatrimonyNumber: reserved?.patrimonyNumber ?? null,
      reservedAt,
      reservationExpiresAt: reservedAt ? plusHours(reservedAt, RESERVATION_HOURS) : null,
      consecutiveExpirations: 0,
      removedReason: seed.removedReason ?? null,
      closedAt,
      createdBy: 'operador',
      createdAt: queuedAt,
      updatedAt: reservedAt ?? closedAt ?? queuedAt,
    };
  });
}

interface OrderSeed {
  beneficiaryId: number;
  type: EquipmentType;
  status: OrderStatus;
  createdAt: [number, string];
  needReason: string;
  requester?: [string, string];
  assisted?: boolean;
  decided?: [number, string];
  rejectionReason?: string;
}

const ORDERS: OrderSeed[] = [
  {
    beneficiaryId: 16,
    type: 'ANDADOR',
    status: 'PENDENTE_ANALISE',
    createdAt: [-1, '15:40:00'],
    needReason: 'Fratura no tornozelo; orientação médica para não apoiar o pé por 6 semanas.',
    requester: ['Cláudia Bortolini', 'Mãe'],
  },
  {
    beneficiaryId: 10,
    type: 'MULETAS',
    status: 'PENDENTE_ANALISE',
    createdAt: [0, '09:10:00'],
    needReason: 'Cirurgia no joelho marcada para a próxima semana.',
    assisted: true,
  },
  {
    beneficiaryId: 14,
    type: 'CADEIRA_DE_RODAS',
    status: 'EM_FILA_ESPERA',
    createdAt: [-12, '10:30:00'],
    needReason: 'Mobilidade reduzida após cirurgia de quadril.',
    decided: [-12, 'operador'],
  },
  {
    beneficiaryId: 4,
    type: 'CADEIRA_DE_BANHO',
    status: 'APROVADO',
    createdAt: [-26, '14:00:00'],
    needReason: 'Dificuldade para tomar banho sozinho após cirurgia na coluna.',
    decided: [-25, 'operador'],
  },
  {
    beneficiaryId: 17,
    type: 'ANDADOR',
    status: 'REJEITADO',
    createdAt: [-16, '08:45:00'],
    needReason: 'Fraqueza nas pernas.',
    decided: [-15, 'admin'],
    rejectionReason: 'Beneficiário mudou-se para outra cidade; atendimento pelo clube local.',
  },
];

export function createSeedOrders(
  beneficiaries: BeneficiaryResponse[],
  today: Date = new Date(),
): LoanOrderResponse[] {
  return ORDERS.map((seed, index) => {
    const b = beneficiaries.find((x) => x.id === seed.beneficiaryId);
    return {
      id: index + 1,
      beneficiaryId: seed.beneficiaryId,
      beneficiaryName: b?.fullName ?? null,
      maskedCpf: b?.maskedCpf ?? null,
      phone: b?.phone ?? null,
      city: b?.city ?? null,
      state: b?.state ?? null,
      forSelf: seed.requester === undefined,
      requesterName: seed.requester?.[0] ?? null,
      requesterRelationship: seed.requester?.[1] ?? null,
      equipmentType: seed.type,
      equipmentTypeDescription: EQUIPMENT_TYPE_LABEL[seed.type],
      needReason: seed.needReason,
      status: seed.status,
      statusDescription: ORDER_STATUS_LABEL[seed.status],
      rejectionReason: seed.rejectionReason ?? null,
      assistedRegistration: seed.assisted === true,
      decidedBy: seed.decided?.[1] ?? null,
      decidedAt: seed.decided ? isoDateTimeFromToday(seed.decided[0], '16:00:00', today) : null,
      createdAt: isoDateTimeFromToday(seed.createdAt[0], seed.createdAt[1], today),
    };
  });
}
