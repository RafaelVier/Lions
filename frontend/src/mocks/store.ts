import type {
  AuditLogResponse,
  BeneficiaryResponse,
  DownloadedFile,
  EquipmentResponse,
  EquipmentTypeResponse,
  HelpContentResponse,
  LoanOrderResponse,
  LoanResponse,
  MaintenanceResponse,
  NotificationResponse,
  OccurrenceResponse,
  SystemParameterResponse,
  UserResponse,
  WaitlistEntryResponse,
} from '@/types/api';
import { RETURN_CONDITION_LABEL } from '@/types/api';
import {
  createSeedAudit,
  createSeedEquipmentTypes,
  createSeedHelp,
  createSeedParameters,
  createSeedUsers,
} from '@/mocks/data/admin';
import { createSeedBeneficiaries } from '@/mocks/data/beneficiaries';
import { createSeedEquipment } from '@/mocks/data/equipment';
import { createSeedLoans } from '@/mocks/data/loans';
import { createSeedMaintenances } from '@/mocks/data/maintenances';
import { createSeedOrders, createSeedWaitlist } from '@/mocks/data/queue';
import { createSeedNotifications, createSeedOccurrences } from '@/mocks/data/records';

export interface MockDb {
  equipment: EquipmentResponse[];
  loans: LoanResponse[];
  beneficiaries: BeneficiaryResponse[];
  orders: LoanOrderResponse[];
  waitlist: WaitlistEntryResponse[];
  maintenances: MaintenanceResponse[];
  occurrences: OccurrenceResponse[];
  notifications: NotificationResponse[];
  users: UserResponse[];
  help: HelpContentResponse[];
  parameters: SystemParameterResponse[];
  equipmentTypes: EquipmentTypeResponse[];
  audit: AuditLogResponse[];
  // termo assinado digitalizado enviado na assinatura física, por empréstimo
  signedTerms: Record<number, DownloadedFile>;
}

const TERM_DAYS = 30;

function plusDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Completa os empréstimos de exemplo com o histórico de renovações e a vistoria da devolução.
function completeLoans(loans: LoanResponse[]): void {
  let renewalId = 0;
  for (const loan of loans) {
    const initialDue = loan.initialExpectedReturnDate ?? loan.expectedReturnDate;
    loan.renewals = [];
    for (let k = 1; k <= loan.renewalCount; k++) {
      const previousDueDate = plusDays(initialDue, TERM_DAYS * (k - 1));
      loan.renewals.push({
        id: ++renewalId,
        loanId: loan.id,
        previousDueDate,
        newDueDate: plusDays(initialDue, TERM_DAYS * k),
        renewedBy: 'operador',
        renewedAt: `${plusDays(previousDueDate, -3)}T10:00:00`,
      });
    }
    if (loan.status === 'DEVOLVIDO') {
      const damaged = loan.id === 9;
      const condition = damaged ? 'PRECISA_MANUTENCAO' : 'BOM_ESTADO';
      loan.returnInfo = {
        id: loan.id,
        loanId: loan.id,
        returnDate: (loan.returnedAt ?? '').slice(0, 10),
        returnCondition: condition,
        returnConditionDescription: RETURN_CONDITION_LABEL[condition],
        damageDescription: damaged ? 'Assento trincado.' : null,
        returnPhotoUrl: null,
        hasDamage: damaged,
        receivedBy: 'operador',
        createdAt: loan.returnedAt,
      };
    }
  }
}

function seed(today?: Date): MockDb {
  const equipment = createSeedEquipment(today);
  const beneficiaries = createSeedBeneficiaries(today);
  const loans = createSeedLoans(equipment, today);
  completeLoans(loans);
  return {
    equipment,
    loans,
    beneficiaries,
    orders: createSeedOrders(beneficiaries, today),
    waitlist: createSeedWaitlist(beneficiaries, equipment, today),
    maintenances: createSeedMaintenances(equipment, today),
    occurrences: createSeedOccurrences(beneficiaries, today),
    notifications: createSeedNotifications(beneficiaries, today),
    users: createSeedUsers(today),
    help: createSeedHelp(today),
    parameters: createSeedParameters(),
    equipmentTypes: createSeedEquipmentTypes(today),
    audit: createSeedAudit(today),
    signedTerms: {},
  };
}

// Único repositório em memória; as telas o alteram só por meio dos services.
export const mockDb: MockDb = seed();

// Recria os dados de exemplo mantendo a identidade de `mockDb`.
export function resetMockDb(today?: Date): void {
  Object.assign(mockDb, seed(today));
}
