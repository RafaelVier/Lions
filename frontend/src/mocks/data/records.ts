import type {
  BeneficiaryResponse,
  NotificationChannel,
  NotificationResponse,
  NotificationStatus,
  NotificationType,
  OccurrenceResponse,
  RecipientType,
} from '@/types/api';
import {
  NOTIFICATION_STATUS_LABEL,
  NOTIFICATION_TYPE_LABEL,
  OCCURRENCE_STATUS_LABEL,
  OCCURRENCE_TYPE_LABEL,
} from '@/types/api';
import { isoDateFromToday, isoDateTimeFromToday } from '@/mocks/data/dates';

export function createSeedOccurrences(
  beneficiaries: BeneficiaryResponse[],
  today: Date = new Date(),
): OccurrenceResponse[] {
  const name = (id: number) => beneficiaries.find((b) => b.id === id)?.fullName ?? null;
  return [
    {
      id: 1,
      beneficiaryId: 9,
      beneficiaryName: name(9),
      loanId: 9,
      type: 'DANO',
      typeDescription: OCCURRENCE_TYPE_LABEL.DANO,
      status: 'ABERTA',
      statusDescription: OCCURRENCE_STATUS_LABEL.ABERTA,
      description: 'Avaria na devolução do equipamento LCM-CB-0003: assento trincado.',
      automatic: true,
      createdBy: 'operador',
      createdAt: isoDateTimeFromToday(-35, '14:30:00', today),
      resolvedAt: null,
      resolvedBy: null,
      resolutionNote: null,
    },
    {
      id: 2,
      beneficiaryId: 5,
      beneficiaryName: name(5),
      loanId: null,
      type: 'INADIMPLENCIA',
      typeDescription: OCCURRENCE_TYPE_LABEL.INADIMPLENCIA,
      status: 'RESOLVIDA',
      statusDescription: OCCURRENCE_STATUS_LABEL.RESOLVIDA,
      description: 'Empréstimo anterior com 30 dias de atraso (RN27).',
      automatic: true,
      createdBy: 'sistema',
      createdAt: isoDateTimeFromToday(-120, '01:00:00', today),
      resolvedAt: isoDateTimeFromToday(-100, '10:00:00', today),
      resolvedBy: 'admin',
      resolutionNote: 'Equipamento devolvido; beneficiário orientado sobre os prazos.',
    },
  ];
}

export function whatsAppLink(phone: string | null, message: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  return `https://wa.me/55${digits}?text=${encodeURIComponent(message)}`;
}

interface NotificationSeed {
  recipient: RecipientType;
  beneficiaryId?: number;
  loanId?: number;
  channel: NotificationChannel;
  type: NotificationType;
  status: NotificationStatus;
  message: string;
  attempts?: number;
  error?: string;
  daysAgo: number;
  resolvedBy?: string;
}

const SEEDS: NotificationSeed[] = [
  {
    recipient: 'BENEFICIARIO',
    beneficiaryId: 1,
    loanId: 1,
    channel: 'WHATSAPP',
    type: 'ATRASO',
    status: 'ENVIADA',
    message:
      'Olá, Maria! A devolução da Cadeira de Rodas LCM-CR-0001 está atrasada. Entre em contato com o Lions Clube.',
    daysAgo: 0,
  },
  {
    recipient: 'BENEFICIARIO',
    beneficiaryId: 2,
    loanId: 2,
    channel: 'WHATSAPP',
    type: 'ATRASO',
    status: 'AGUARDANDO_CONTATO_MANUAL',
    message:
      'Olá, José! A devolução da Cadeira de Rodas LCM-CR-0002 está atrasada. Entre em contato com o Lions Clube.',
    attempts: 3,
    error: 'Canal sem credenciais configuradas.',
    daysAgo: 1,
  },
  {
    recipient: 'BENEFICIARIO',
    beneficiaryId: 3,
    loanId: 3,
    channel: 'SMS',
    type: 'ATRASO',
    status: 'FALHA',
    message: 'Lions Clube: a devolução da Cadeira de Rodas LCM-CR-0003 está atrasada.',
    attempts: 2,
    error: 'Número inválido no provedor de SMS.',
    daysAgo: 0,
  },
  {
    recipient: 'BENEFICIARIO',
    beneficiaryId: 6,
    loanId: 6,
    channel: 'WHATSAPP',
    type: 'VENCIMENTO_HOJE',
    status: 'ENVIADA',
    message: 'Olá, Antônio! Hoje vence o empréstimo do Andador LCM-AN-0001.',
    daysAgo: 0,
  },
  {
    recipient: 'BENEFICIARIO',
    beneficiaryId: 11,
    channel: 'WHATSAPP',
    type: 'RESERVA_DISPONIVEL',
    status: 'ENVIADA',
    message:
      'Olá, Joana! A Cadeira de Rodas LCM-CR-0004 está reservada para você por 48 horas. Venha retirar no Lions Clube.',
    daysAgo: 0,
  },
  {
    recipient: 'BENEFICIARIO',
    beneficiaryId: 12,
    channel: 'SMS',
    type: 'RESERVA_DISPONIVEL',
    status: 'AGUARDANDO_CONTATO_MANUAL',
    message:
      'Olá, Francisco! A Cadeira de Rodas LCM-CR-0007 está reservada para você por 48 horas. Venha retirar no Lions Clube.',
    attempts: 3,
    error: 'Canal sem credenciais configuradas.',
    daysAgo: 1,
  },
  {
    recipient: 'BENEFICIARIO',
    beneficiaryId: 4,
    loanId: 4,
    channel: 'WHATSAPP',
    type: 'GERAL',
    status: 'CONCLUIDA_MANUALMENTE',
    message: 'Olá, Carlos! Seu empréstimo da Cadeira de Banho já pode ser renovado.',
    attempts: 3,
    daysAgo: 2,
    resolvedBy: 'operador',
  },
  {
    recipient: 'ADMINISTRADOR',
    channel: 'EMAIL',
    type: 'RESUMO_DIARIO',
    status: 'ENVIADA',
    message: 'Resumo diário: 3 empréstimos em atraso, 3 manutenções em andamento.',
    daysAgo: 0,
  },
  {
    recipient: 'ADMINISTRADOR',
    channel: 'EMAIL',
    type: 'PREVENTIVA_VENCIDA',
    status: 'ENVIADA',
    message: 'Revisão preventiva pendente: LCM-CB-0004 (12 meses) e LCM-AN-0003 (11 ciclos).',
    daysAgo: 1,
  },
];

export function createSeedNotifications(
  beneficiaries: BeneficiaryResponse[],
  today: Date = new Date(),
): NotificationResponse[] {
  return SEEDS.map((seed, index) => {
    const b = beneficiaries.find((x) => x.id === seed.beneficiaryId);
    const createdAt = isoDateTimeFromToday(-seed.daysAgo, '08:00:00', today);
    const manual =
      seed.status === 'AGUARDANDO_CONTATO_MANUAL' || seed.status === 'CONCLUIDA_MANUALMENTE';
    return {
      id: index + 1,
      recipientType: seed.recipient,
      beneficiaryId: b?.id ?? null,
      beneficiaryName: b?.fullName ?? null,
      beneficiaryPhone: b?.phone ?? null,
      loanId: seed.loanId ?? null,
      channel: seed.channel,
      type: seed.type,
      typeDescription: NOTIFICATION_TYPE_LABEL[seed.type],
      message: seed.message,
      status: seed.status,
      statusDescription: NOTIFICATION_STATUS_LABEL[seed.status],
      attempts: seed.attempts ?? 1,
      lastError: seed.error ?? null,
      waLink: manual && b ? whatsAppLink(b.phone, seed.message) : null,
      referenceDate: isoDateFromToday(-seed.daysAgo, today),
      sentAt: seed.status === 'ENVIADA' ? createdAt : null,
      resolvedBy: seed.resolvedBy ?? null,
      resolvedAt: seed.resolvedBy ? isoDateTimeFromToday(-seed.daysAgo, '15:00:00', today) : null,
      createdAt,
    };
  });
}
