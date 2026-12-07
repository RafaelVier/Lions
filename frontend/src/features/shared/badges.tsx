import { Badge, type BadgeTone } from '@/components/ui';
import type {
  MaintenanceStatus,
  NotificationStatus,
  OccurrenceStatus,
  OrderStatus,
  WaitlistStatus,
} from '@/types/api';
import {
  MAINTENANCE_STATUS_LABEL,
  NOTIFICATION_STATUS_LABEL,
  OCCURRENCE_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  WAITLIST_STATUS_LABEL,
} from '@/types/api';

const ORDER_TONE: Record<OrderStatus, BadgeTone> = {
  PENDENTE_ANALISE: 'warning',
  APROVADO: 'success',
  REJEITADO: 'danger',
  EM_FILA_ESPERA: 'info',
  CANCELADO: 'muted',
};

const WAITLIST_TONE: Record<WaitlistStatus, BadgeTone> = {
  AGUARDANDO: 'warning',
  RESERVADO: 'info',
  ATENDIDO: 'success',
  REMOVIDO: 'muted',
};

const MAINTENANCE_TONE: Record<MaintenanceStatus, BadgeTone> = {
  EM_ANDAMENTO: 'warning',
  CONCLUIDA_APTO: 'success',
  CONCLUIDA_INSERVIVEL: 'muted',
};

const NOTIFICATION_TONE: Record<NotificationStatus, BadgeTone> = {
  PENDENTE: 'info',
  ENVIADA: 'success',
  FALHA: 'danger',
  AGUARDANDO_CONTATO_MANUAL: 'warning',
  CONCLUIDA_MANUALMENTE: 'muted',
};

export function OrderStatusBadge({ status }: { status: OrderStatus | null }) {
  if (!status) return null;
  return <Badge tone={ORDER_TONE[status]}>{ORDER_STATUS_LABEL[status]}</Badge>;
}

export function WaitlistStatusBadge({ status }: { status: WaitlistStatus }) {
  return <Badge tone={WAITLIST_TONE[status]}>{WAITLIST_STATUS_LABEL[status]}</Badge>;
}

export function MaintenanceStatusBadge({ status }: { status: MaintenanceStatus }) {
  return <Badge tone={MAINTENANCE_TONE[status]}>{MAINTENANCE_STATUS_LABEL[status]}</Badge>;
}

export function NotificationStatusBadge({ status }: { status: NotificationStatus }) {
  return <Badge tone={NOTIFICATION_TONE[status]}>{NOTIFICATION_STATUS_LABEL[status]}</Badge>;
}

export function OccurrenceStatusBadge({ status }: { status: OccurrenceStatus }) {
  return (
    <Badge tone={status === 'ABERTA' ? 'danger' : 'success'}>
      {OCCURRENCE_STATUS_LABEL[status]}
    </Badge>
  );
}
