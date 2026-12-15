// Espelha os DTOs do backend (pasta backend/ desta branch). Confira no Swagger quando o backend mudar.
// Datas (LocalDate/LocalDateTime) chegam como string ISO sem fuso; BigDecimal chega como número.

export type UserRole = 'ROLE_ADMIN' | 'ROLE_OPERATOR' | 'ROLE_VIEWER';
export type EquipmentStatus =
  'DISPONIVEL' | 'RESERVADO' | 'EMPRESTADO' | 'EM_MANUTENCAO' | 'BAIXADO';
export type EquipmentType =
  'CADEIRA_DE_RODAS' | 'CADEIRA_DE_BANHO' | 'ANDADOR' | 'MULETAS' | 'OUTROS';
export type EquipmentCondition = 'BOM' | 'REGULAR' | 'RUIM';
export type LoanStatus = 'PENDENTE_ASSINATURA' | 'ATIVO' | 'ATRASADO' | 'DEVOLVIDO' | 'CANCELADO';
export type OrderStatus =
  'PENDENTE_ANALISE' | 'APROVADO' | 'REJEITADO' | 'EM_FILA_ESPERA' | 'CANCELADO';
export type SignatureType = 'FISICA_DIGITALIZADA' | 'DIGITAL';
export type ReturnCondition = 'BOM_ESTADO' | 'PRECISA_MANUTENCAO' | 'DANIFICADO';
export type WriteOffReason = 'INSERVIVEL' | 'PERDA' | 'FURTO' | 'DOACAO';
export type MaintenanceStatus = 'EM_ANDAMENTO' | 'CONCLUIDA_APTO' | 'CONCLUIDA_INSERVIVEL';
export type MaintenanceType = 'CORRETIVA' | 'PREVENTIVA';
export type MaintenanceVerdict = 'APTO' | 'INSERVIVEL';
export type CostType = 'PECA' | 'SERVICO';
export type WaitlistStatus = 'AGUARDANDO' | 'RESERVADO' | 'ATENDIDO' | 'REMOVIDO';
export type PriorityReason = 'URGENCIA_SAUDE' | 'PESSOA_IDOSA' | 'POS_OPERATORIO';
export type NotificationChannel = 'WHATSAPP' | 'SMS' | 'EMAIL';
export type NotificationStatus =
  'PENDENTE' | 'ENVIADA' | 'FALHA' | 'AGUARDANDO_CONTATO_MANUAL' | 'CONCLUIDA_MANUALMENTE';
export type NotificationType =
  | 'LEMBRETE_7_DIAS'
  | 'LEMBRETE_1_DIA'
  | 'VENCIMENTO_HOJE'
  | 'ATRASO'
  | 'RESERVA_DISPONIVEL'
  | 'INADIMPLENCIA'
  | 'RESUMO_DIARIO'
  | 'CONTATO_MANUAL'
  | 'PREVENTIVA_VENCIDA'
  | 'CONFLITO_SINCRONIZACAO'
  | 'GERAL';
export type RecipientType = 'BENEFICIARIO' | 'ADMINISTRADOR';
export type OccurrenceType = 'DANO' | 'INADIMPLENCIA';
export type OccurrenceStatus = 'ABERTA' | 'RESOLVIDA';
export type ReportType = 'INVENTARIO' | 'EMPRESTIMOS' | 'ASSISTIDOS' | 'MANUTENCOES';
export type ReportFormat = 'PDF' | 'CSV';
export type HelpContentType = 'TUTORIAL' | 'DICA' | 'FAQ' | 'ONBOARDING';
export type HelpAudience = 'PUBLICO' | 'ADMIN' | 'OPERADOR' | 'CONSULTA';
export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'INACTIVATE'
  | 'REACTIVATE'
  | 'STATUS_CHANGE'
  | 'CANCEL'
  | 'ANONYMIZE'
  | 'ADJUSTMENT'
  | 'LOGIN'
  | 'LOGOUT'
  | 'SESSION_EXPIRED'
  | 'EXPORT';
export type EquipmentOperation =
  | 'EMPRESTAR'
  | 'REGISTRAR_ASSINATURA'
  | 'REGISTRAR_DEVOLUCAO'
  | 'RENOVAR'
  | 'ABRIR_MANUTENCAO'
  | 'LANCAR_CUSTO'
  | 'ENCERRAR_MANUTENCAO'
  | 'BAIXAR'
  | 'EDITAR'
  | 'IMPRIMIR_QRCODE'
  | 'VER_HISTORICO';

export const USER_ROLE_LABEL: Record<UserRole, string> = {
  ROLE_ADMIN: 'Administrador',
  ROLE_OPERATOR: 'Operador',
  ROLE_VIEWER: 'Consulta',
};

export const EQUIPMENT_STATUS_LABEL: Record<EquipmentStatus, string> = {
  DISPONIVEL: 'Disponível',
  RESERVADO: 'Reservado',
  EMPRESTADO: 'Emprestado',
  EM_MANUTENCAO: 'Em manutenção',
  BAIXADO: 'Baixado',
};

export const EQUIPMENT_TYPE_LABEL: Record<EquipmentType, string> = {
  CADEIRA_DE_RODAS: 'Cadeira de Rodas',
  CADEIRA_DE_BANHO: 'Cadeira de Banho',
  ANDADOR: 'Andador',
  MULETAS: 'Muletas',
  OUTROS: 'Outros',
};

export const EQUIPMENT_CONDITION_LABEL: Record<EquipmentCondition, string> = {
  BOM: 'Bom',
  REGULAR: 'Regular',
  RUIM: 'Ruim',
};

export const LOAN_STATUS_LABEL: Record<LoanStatus, string> = {
  PENDENTE_ASSINATURA: 'Pendente de assinatura',
  ATIVO: 'Ativo',
  ATRASADO: 'Atrasado',
  DEVOLVIDO: 'Devolvido',
  CANCELADO: 'Cancelado',
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDENTE_ANALISE: 'Pendente de análise',
  APROVADO: 'Aprovado',
  REJEITADO: 'Rejeitado',
  EM_FILA_ESPERA: 'Em fila de espera',
  CANCELADO: 'Cancelado',
};

export const SIGNATURE_TYPE_LABEL: Record<SignatureType, string> = {
  FISICA_DIGITALIZADA: 'Física (digitalizada)',
  DIGITAL: 'Digital',
};

export const RETURN_CONDITION_LABEL: Record<ReturnCondition, string> = {
  BOM_ESTADO: 'Em bom estado',
  PRECISA_MANUTENCAO: 'Precisa de manutenção',
  DANIFICADO: 'Danificado',
};

export const WRITE_OFF_REASON_LABEL: Record<WriteOffReason, string> = {
  INSERVIVEL: 'Inservível',
  PERDA: 'Perda',
  FURTO: 'Furto',
  DOACAO: 'Doação',
};

export const MAINTENANCE_STATUS_LABEL: Record<MaintenanceStatus, string> = {
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDA_APTO: 'Concluída - apto',
  CONCLUIDA_INSERVIVEL: 'Concluída - inservível',
};

export const MAINTENANCE_TYPE_LABEL: Record<MaintenanceType, string> = {
  CORRETIVA: 'Corretiva',
  PREVENTIVA: 'Preventiva',
};

export const MAINTENANCE_VERDICT_LABEL: Record<MaintenanceVerdict, string> = {
  APTO: 'Apto',
  INSERVIVEL: 'Inservível',
};

export const COST_TYPE_LABEL: Record<CostType, string> = {
  PECA: 'Peça',
  SERVICO: 'Serviço',
};

export const WAITLIST_STATUS_LABEL: Record<WaitlistStatus, string> = {
  AGUARDANDO: 'Aguardando',
  RESERVADO: 'Reservado',
  ATENDIDO: 'Atendido',
  REMOVIDO: 'Removido',
};

export const PRIORITY_REASON_LABEL: Record<PriorityReason, string> = {
  URGENCIA_SAUDE: 'Urgência de saúde',
  PESSOA_IDOSA: 'Pessoa idosa',
  POS_OPERATORIO: 'Pós-operatório',
};

export const NOTIFICATION_CHANNEL_LABEL: Record<NotificationChannel, string> = {
  WHATSAPP: 'WhatsApp',
  SMS: 'SMS',
  EMAIL: 'E-mail',
};

export const NOTIFICATION_STATUS_LABEL: Record<NotificationStatus, string> = {
  PENDENTE: 'Pendente',
  ENVIADA: 'Enviada',
  FALHA: 'Falha',
  AGUARDANDO_CONTATO_MANUAL: 'Aguardando contato manual',
  CONCLUIDA_MANUALMENTE: 'Concluída manualmente',
};

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  LEMBRETE_7_DIAS: 'Lembrete 7 dias antes do vencimento',
  LEMBRETE_1_DIA: 'Lembrete 1 dia antes do vencimento',
  VENCIMENTO_HOJE: 'Vencimento hoje',
  ATRASO: 'Atraso',
  RESERVA_DISPONIVEL: 'Reserva disponível',
  INADIMPLENCIA: 'Inadimplência',
  RESUMO_DIARIO: 'Resumo diário',
  CONTATO_MANUAL: 'Contato manual',
  PREVENTIVA_VENCIDA: 'Manutenção preventiva vencida',
  CONFLITO_SINCRONIZACAO: 'Conflito de sincronização offline',
  GERAL: 'Geral',
};

export const RECIPIENT_TYPE_LABEL: Record<RecipientType, string> = {
  BENEFICIARIO: 'Beneficiário',
  ADMINISTRADOR: 'Administrador',
};

export const OCCURRENCE_TYPE_LABEL: Record<OccurrenceType, string> = {
  DANO: 'Dano',
  INADIMPLENCIA: 'Inadimplência',
};

export const OCCURRENCE_STATUS_LABEL: Record<OccurrenceStatus, string> = {
  ABERTA: 'Aberta',
  RESOLVIDA: 'Resolvida',
};

export const REPORT_TYPE_LABEL: Record<ReportType, string> = {
  INVENTARIO: 'Inventário',
  EMPRESTIMOS: 'Empréstimos',
  ASSISTIDOS: 'Assistidos',
  MANUTENCOES: 'Manutenções',
};

export const HELP_CONTENT_TYPE_LABEL: Record<HelpContentType, string> = {
  TUTORIAL: 'Tutorial',
  DICA: 'Dica',
  FAQ: 'Pergunta frequente',
  ONBOARDING: 'Onboarding',
};

export const HELP_AUDIENCE_LABEL: Record<HelpAudience, string> = {
  PUBLICO: 'Público',
  ADMIN: 'Administrador',
  OPERADOR: 'Operador',
  CONSULTA: 'Consulta',
};

export const AUDIT_ACTION_LABEL: Record<AuditAction, string> = {
  CREATE: 'Criação',
  UPDATE: 'Alteração',
  INACTIVATE: 'Inativação',
  REACTIVATE: 'Reativação',
  STATUS_CHANGE: 'Mudança de status',
  CANCEL: 'Cancelamento',
  ANONYMIZE: 'Anonimização',
  ADJUSTMENT: 'Ajuste',
  LOGIN: 'Login',
  LOGOUT: 'Logout',
  SESSION_EXPIRED: 'Sessão expirada por inatividade',
  EXPORT: 'Exportação',
};

export const EQUIPMENT_OPERATION_LABEL: Record<EquipmentOperation, string> = {
  EMPRESTAR: 'Registrar empréstimo',
  REGISTRAR_ASSINATURA: 'Registrar assinatura do termo',
  REGISTRAR_DEVOLUCAO: 'Registrar devolução',
  RENOVAR: 'Renovar empréstimo',
  ABRIR_MANUTENCAO: 'Abrir manutenção',
  LANCAR_CUSTO: 'Lançar custo de manutenção',
  ENCERRAR_MANUTENCAO: 'Encerrar manutenção',
  BAIXAR: 'Dar baixa',
  EDITAR: 'Editar cadastro',
  IMPRIMIR_QRCODE: 'Imprimir etiqueta (QR Code)',
  VER_HISTORICO: 'Ver histórico',
};

// Ordem fixa usada em selects e filtros.
export const EQUIPMENT_TYPES = Object.keys(EQUIPMENT_TYPE_LABEL) as EquipmentType[];
export const EQUIPMENT_STATUSES = Object.keys(EQUIPMENT_STATUS_LABEL) as EquipmentStatus[];
export const EQUIPMENT_CONDITIONS = Object.keys(EQUIPMENT_CONDITION_LABEL) as EquipmentCondition[];
export const LOAN_STATUSES = Object.keys(LOAN_STATUS_LABEL) as LoanStatus[];
export const USER_ROLES = Object.keys(USER_ROLE_LABEL) as UserRole[];
export const NOTIFICATION_CHANNELS = Object.keys(
  NOTIFICATION_CHANNEL_LABEL,
) as NotificationChannel[];

// ---------- autenticação e usuários (RF01) ----------

export interface LoginRequest {
  username: string;
  password: string;
}

export interface UserResponse {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  roleDescription: string | null;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AuthResponse {
  token: string;
  type: 'Bearer';
  expiresIn: number; // segundos
  expiresAt: string;
  user: UserResponse;
}

export interface UserCreateRequest {
  username: string;
  fullName: string | null;
  email: string;
  password: string;
  role: UserRole;
}

export interface UserUpdateRequest {
  fullName: string | null;
  email: string;
}

export interface PasswordChangeRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ProblemDetail {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string>;
}

export interface ReasonRequest {
  reason: string;
}

// ---------- beneficiários (RF02, RF09) ----------

export interface BeneficiaryRequest {
  fullName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  email: string | null;
  cep: string;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  alternativeContactName: string;
  alternativeContactPhone: string;
  alternativeContactRelationship: string | null;
  legallyIncapable: boolean;
  legalGuardianName: string | null;
  legalGuardianCpf: string | null;
  legalGuardianPhone: string | null;
  legalGuardianEmail: string | null;
  legalGuardianRelationship: string | null;
  notes: string | null;
  consentGranted: boolean;
  consentGivenBy: string | null;
  notificationChannels: NotificationChannel[];
}

export interface BeneficiaryResponse {
  id: number;
  fullName: string;
  cpf: string | null;
  maskedCpf: string | null;
  birthDate: string | null;
  age: number | null;
  minor: boolean;
  requiresLegalGuardian: boolean;
  phone: string | null;
  email: string | null;
  cep: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  alternativeContactName: string | null;
  alternativeContactPhone: string | null;
  alternativeContactRelationship: string | null;
  legallyIncapable: boolean;
  legalGuardianName: string | null;
  legalGuardianCpf: string | null;
  legalGuardianPhone: string | null;
  legalGuardianEmail: string | null;
  legalGuardianRelationship: string | null;
  consentGranted: boolean;
  consentTimestamp: string | null;
  consentGivenBy: string | null;
  notificationChannels: NotificationChannel[] | null;
  active: boolean;
  inactivatedAt: string | null;
  inactivationReason: string | null;
  anonymized: boolean;
  anonymizedAt: string | null;
  notes: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface BeneficiarySummaryResponse {
  id: number;
  fullName: string;
  maskedCpf: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  active: boolean;
  anonymized: boolean;
  createdAt: string | null;
}

export interface BeneficiaryRestriction {
  blocked: boolean;
  hasOpenLoan: boolean;
  hasOpenOccurrence: boolean;
  reasons: string[];
  hasOverdueLoan: boolean;
  hasPendingSignature: boolean;
  inactive: boolean;
}

export interface ConsentRequest {
  consentGranted: boolean;
  notificationChannels: NotificationChannel[];
  consentGivenBy: string | null;
}

export interface CepAddressResponse {
  cep: string;
  street: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  ibgeCode: string | null;
  ddd: string | null;
}

export interface BeneficiaryHistoryResponse {
  beneficiary: BeneficiaryResponse;
  restriction: BeneficiaryRestriction;
  loans: LoanResponse[];
  orders: LoanOrderResponse[];
  waitlist: WaitlistEntryResponse[];
  occurrences: OccurrenceResponse[];
}

// ---------- equipamentos (RF03, RF04) ----------

export interface EquipmentSpecification {
  name: string;
  value: string;
}

export interface EquipmentResponse {
  id: number;
  patrimonyNumber: string;
  type: EquipmentType;
  typeDescription: string;
  size: string | null;
  manufactureYear: number | null;
  specifications: EquipmentSpecification[] | null;
  condition: EquipmentCondition | null;
  conditionDescription: string | null;
  status: EquipmentStatus;
  statusDescription: string;
  notes: string | null;
  photoUrl: string | null;
  reservedForBeneficiaryId: number | null;
  writeOffReason: WriteOffReason | null;
  writeOffNotes: string | null;
  writeOffDate: string | null;
  writeOffBy: string | null;
  lastMaintenanceDate: string | null;
  loanCyclesSinceMaintenance: number;
  version: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface EquipmentCreateRequest {
  type: EquipmentType;
  size: string | null;
  manufactureYear: number | null;
  specifications: EquipmentSpecification[];
  condition: EquipmentCondition;
  notes: string | null;
  photoUrl: string | null;
}

// Campos nulos não são alterados; specifications substitui a lista inteira.
export type EquipmentUpdateRequest = Partial<EquipmentCreateRequest>;

export interface WriteOffRequest {
  reason: WriteOffReason;
  notes: string | null;
}

export interface EquipmentScanResponse {
  equipment: EquipmentResponse;
  availableOperations: EquipmentOperation[];
  currentLoanId: number | null;
  currentBeneficiaryId: number | null;
  currentBeneficiaryName: string | null;
  expectedReturnDate: string | null;
  openMaintenanceId: number | null;
  reservedForBeneficiaryId: number | null;
  reservedForBeneficiaryName: string | null;
}

export interface EquipmentHistoryResponse {
  equipment: EquipmentResponse;
  loans: LoanResponse[];
  maintenances: MaintenanceResponse[];
  loanCount: number;
  totalMaintenanceCost: number;
}

export interface EquipmentTypeResponse {
  code: EquipmentType;
  description: string;
  loanDays: number | null;
  effectiveLoanDays: number;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface EquipmentTypeUpdateRequest {
  description: string;
  loanDays: number | null;
}

// ---------- empréstimos (RF05, RF07, RF10) ----------

export interface LoanResponse {
  id: number;
  beneficiaryId: number | null;
  beneficiaryName: string | null;
  equipmentId: number | null;
  patrimonyNumber: string | null;
  equipmentType: EquipmentType | null;
  equipmentTypeDescription: string | null;
  orderId: number | null;
  status: LoanStatus;
  statusDescription: string;
  loanDate: string;
  initialExpectedReturnDate: string | null;
  expectedReturnDate: string;
  renewalCount: number;
  lastRenewalDate: string | null;
  retroactive: boolean;
  retroactiveJustification: string | null;
  initialCondition: EquipmentCondition | null;
  deliveryNotes: string | null;
  deliveryPhotoUrl: string | null;
  termAvailable: boolean;
  termHashSha256: string | null;
  termGeneratedAt: string | null;
  signatureType: SignatureType | null;
  signedAt: string | null;
  signedByName: string | null;
  signatureRegisteredBy: string | null;
  createdBy: string | null;
  returnedAt: string | null;
  cancelReason: string | null;
  canceledBy: string | null;
  canceledAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  overdue: boolean;
  daysOverdue: number;
  dueSoon: boolean;
  requiresLegalGuardian: boolean;
  signedDocumentAvailable: boolean;
  beneficiaryPhone: string | null;
  signatoryName: string | null;
  whatsappLink: string | null;
  canRenew: boolean | null;
  renewalBlockers: string[] | null;
  renewals: LoanRenewalResponse[] | null;
  returnInfo: LoanReturnResponse | null;
  adjustments: AdjustmentResponse[] | null;
}

export interface LoanRenewalResponse {
  id: number;
  loanId: number;
  previousDueDate: string;
  newDueDate: string;
  renewedBy: string | null;
  renewedAt: string | null;
}

export interface LoanReturnResponse {
  id: number;
  loanId: number;
  returnDate: string;
  returnCondition: ReturnCondition | null;
  returnConditionDescription: string | null;
  damageDescription: string | null;
  returnPhotoUrl: string | null;
  hasDamage: boolean;
  receivedBy: string | null;
  createdAt: string | null;
}

export interface AdjustmentResponse {
  id: number;
  description: string;
  reason: string | null;
  registeredBy: string | null;
  registeredAt: string | null;
}

export interface LoanCreateRequest {
  beneficiaryId: number;
  equipmentId: number;
  orderId?: number | null;
  loanDate?: string | null;
  retroactiveJustification?: string | null;
  deliveryNotes?: string | null;
  deliveryPhotoUrl?: string | null;
}

export interface LoanReturnRequest {
  returnCondition: ReturnCondition;
  damageDescription: string | null;
  returnPhotoUrl: string | null;
  returnDate: string | null;
}

export interface DigitalSignatureRequest {
  signerName: string | null;
}

export interface AdjustmentRequest {
  description: string;
  reason: string;
}

// ---------- solicitações (pedidos) ----------

export interface LoanOrderResponse {
  id: number | null;
  beneficiaryId: number | null;
  beneficiaryName: string | null;
  maskedCpf: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  forSelf: boolean;
  requesterName: string | null;
  requesterRelationship: string | null;
  equipmentType: EquipmentType | null;
  equipmentTypeDescription: string | null;
  needReason: string | null;
  status: OrderStatus | null;
  statusDescription: string | null;
  rejectionReason: string | null;
  assistedRegistration: boolean;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string | null;
}

export interface LoanOrderApprovalRequest {
  equipmentId: number;
  loanDate: string | null;
  retroactiveJustification: string | null;
  deliveryNotes: string | null;
  deliveryPhotoUrl: string | null;
}

export interface LoanOrderDecisionResponse {
  order: LoanOrderResponse;
  loan: LoanResponse | null;
  waitlistEntry: WaitlistEntryResponse | null;
}

// ---------- fila de espera (RF06) ----------

export interface WaitlistEntryResponse {
  id: number;
  beneficiaryId: number | null;
  beneficiaryName: string | null;
  equipmentType: EquipmentType;
  equipmentTypeDescription: string | null;
  orderId: number | null;
  status: WaitlistStatus;
  statusDescription: string | null;
  position: number | null;
  queuedAt: string | null;
  originalRequestedAt: string | null;
  priority: boolean;
  priorityReason: PriorityReason | null;
  priorityJustification: string | null;
  priorityAuthorizedBy: string | null;
  beneficiaryPhone: string | null;
  reservedEquipmentId: number | null;
  reservedPatrimonyNumber: string | null;
  reservedAt: string | null;
  reservationExpiresAt: string | null;
  consecutiveExpirations: number;
  removedReason: string | null;
  closedAt: string | null;
  createdBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface WaitlistEnqueueRequest {
  beneficiaryId: number;
  equipmentType: EquipmentType;
  orderId?: number | null;
}

export interface WaitlistPriorityRequest {
  reason: PriorityReason;
  justification: string;
}

// ---------- manutenções (RF08) ----------

export interface MaintenanceCostResponse {
  id: number;
  type: CostType;
  typeDescription: string | null;
  description: string;
  partReplaced: string | null;
  amount: number;
  adjustment: boolean;
  adjustmentReason: string | null;
  registeredBy: string | null;
  registeredAt: string | null;
}

export interface MaintenanceResponse {
  id: number;
  equipmentId: number | null;
  patrimonyNumber: string | null;
  equipmentType: EquipmentType | null;
  equipmentTypeDescription: string | null;
  type: MaintenanceType;
  typeDescription: string | null;
  status: MaintenanceStatus;
  statusDescription: string | null;
  entryDate: string;
  exitDate: string | null;
  defectDescription: string;
  technicalResponsible: string | null;
  verdictNotes: string | null;
  originLoanId: number | null;
  openedBy: string | null;
  closedBy: string | null;
  costs: MaintenanceCostResponse[];
  totalCost: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MaintenanceCreateRequest {
  equipmentId: number;
  type: MaintenanceType | null;
  defectDescription: string;
  entryDate: string | null;
  technicalResponsible: string;
}

export interface MaintenanceUpdateRequest {
  defectDescription: string | null;
  technicalResponsible: string | null;
}

export interface MaintenanceCostRequest {
  type: CostType;
  description: string;
  partReplaced: string | null;
  amount: number;
  adjustment: boolean;
  adjustmentReason: string | null;
}

export interface MaintenanceCloseRequest {
  verdict: MaintenanceVerdict;
  notes: string | null;
}

export interface PreventiveMaintenanceDue {
  equipmentId: number;
  patrimonyNumber: string;
  type: EquipmentType;
  lastMaintenanceDate: string | null;
  loanCycles: number;
  reason: string;
}

// ---------- ocorrências ----------

export interface OccurrenceResponse {
  id: number;
  beneficiaryId: number | null;
  beneficiaryName: string | null;
  loanId: number | null;
  type: OccurrenceType;
  typeDescription: string | null;
  status: OccurrenceStatus;
  statusDescription: string | null;
  description: string;
  automatic: boolean;
  createdBy: string | null;
  createdAt: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
}

// ---------- notificações (RF12) ----------

export interface NotificationResponse {
  id: number;
  recipientType: RecipientType;
  beneficiaryId: number | null;
  beneficiaryName: string | null;
  beneficiaryPhone: string | null;
  loanId: number | null;
  channel: NotificationChannel | null;
  type: NotificationType;
  typeDescription: string | null;
  message: string;
  status: NotificationStatus;
  statusDescription: string | null;
  attempts: number;
  lastError: string | null;
  waLink: string | null;
  referenceDate: string | null;
  sentAt: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string | null;
}

export interface DailySummaryResponse {
  date: string;
  generatedAt: string;
  overdueLoans: {
    loanId: number;
    beneficiaryId: number | null;
    beneficiaryName: string | null;
    patrimonyNumber: string;
    equipmentType: EquipmentType;
    expectedReturnDate: string;
    daysOverdue: number;
  }[];
  expiredReservations: {
    waitlistEntryId: number;
    beneficiaryId: number | null;
    beneficiaryName: string | null;
    equipmentType: EquipmentType;
    expiredAt: string;
    removedFromWaitlist: boolean;
  }[];
  openMaintenances: {
    maintenanceId: number;
    equipmentId: number;
    patrimonyNumber: string;
    equipmentType: EquipmentType;
    type: MaintenanceType;
    entryDate: string;
    daysOpen: number;
    technicalResponsible: string | null;
  }[];
  preventiveDue: PreventiveMaintenanceDue[];
}

// ---------- dashboard (RF15) ----------

// GET /dashboard. Valores BigDecimal (taxas e custos) chegam como número.
export interface DashboardResponse {
  start: string | null;
  end: string | null;
  equipmentType: EquipmentType | null;
  generatedAt: string;
  personalDataHidden: boolean;
  occupancy: {
    activeEquipments: number;
    available: number;
    reserved: number;
    loaned: number;
    inMaintenance: number;
    writtenOff: number;
    occupancyRate: number;
  };
  overdueLoans: number;
  waitlist: { waiting: number; reserved: number };
  maintenanceCost: number;
  loanVolume: { loans: number; canceled: number; returns: number; openLoans: number };
  byType: {
    type: EquipmentType;
    description: string;
    activeEquipments: number;
    loaned: number;
    occupancyRate: number;
    overdueLoans: number;
    waiting: number;
    maintenanceCost: number;
    loans: number;
  }[];
  // Nulo para o perfil Consulta (dados pessoais ocultos — RN56).
  overdueItems:
    | {
        loanId: number;
        beneficiaryName: string | null;
        patrimonyNumber: string;
        type: EquipmentType;
        expectedReturnDate: string;
        daysOverdue: number;
      }[]
    | null;
}

// ---------- ajuda e assistente (RF13, RF14) ----------

export interface HelpContentResponse {
  id: number;
  type: HelpContentType;
  typeDescription: string | null;
  title: string;
  content: string;
  keywords: string | null;
  audiences: HelpAudience[];
  displayOrder: number;
  active: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface HelpContentRequest {
  type: HelpContentType;
  title: string;
  content: string;
  keywords: string | null;
  audiences: HelpAudience[];
  displayOrder: number | null;
}

export interface AssistantAnswerResponse {
  question: string | null;
  answers: { id: number; type: HelpContentType; title: string; content: string; score: number }[];
  message: string | null;
}

export interface AllocationSuggestionsResponse {
  generatedAt: string;
  notice: string | null;
  suggestions: {
    equipmentType: EquipmentType;
    equipmentTypeDescription: string;
    equipmentId: number | null;
    patrimonyNumber: string | null;
    source: string | null;
    waitlistEntryId: number | null;
    orderId: number | null;
    beneficiaryId: number | null;
    beneficiaryName: string | null;
    priority: boolean;
    position: number | null;
    reason: string;
  }[];
  attention: {
    waitlistEntryId: number | null;
    beneficiaryId: number | null;
    beneficiaryName: string | null;
    equipmentType: EquipmentType;
    reasons: string[];
  }[];
  summary: {
    equipmentType: EquipmentType;
    equipmentTypeDescription: string;
    available: number;
    reserved: number;
    waiting: number;
    pendingOrders: number;
  }[];
}

// ---------- administração ----------

export interface SystemParameterResponse {
  key: string;
  value: string;
  defaultValue: string | null;
  description: string | null;
  customized: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface AuditLogResponse {
  id: number;
  entityName: string;
  entityId: string | null;
  action: AuditAction;
  actionDescription: string | null;
  username: string | null;
  automatic: boolean;
  originRule: string | null;
  details: unknown;
  occurredAt: string;
}

// Arquivo baixado da API (termo em PDF, QR Code, relatório).
export interface DownloadedFile {
  blob: Blob;
  fileName: string;
}

// ---------- filtros das listagens (viram query string nos services) ----------

export interface EquipmentFilter {
  status?: EquipmentStatus;
  type?: EquipmentType;
  condition?: EquipmentCondition;
}

export interface LoanFilter {
  status?: LoanStatus;
  beneficiaryId?: number;
  equipmentId?: number;
  start?: string;
  end?: string;
  type?: EquipmentType;
}

export interface OrderFilter {
  status?: OrderStatus;
  type?: EquipmentType;
  beneficiaryId?: number;
}

export interface BeneficiaryFilter {
  name?: string;
  document?: string;
  active?: boolean;
}

export interface WaitlistFilter {
  type?: EquipmentType;
  status?: WaitlistStatus;
}

export interface MaintenanceFilter {
  status?: MaintenanceStatus;
  equipmentId?: number;
  type?: MaintenanceType;
}

export interface OccurrenceFilter {
  beneficiaryId?: number;
  status?: OccurrenceStatus;
  type?: OccurrenceType;
}

export interface NotificationFilter {
  status?: NotificationStatus;
  type?: NotificationType;
  recipient?: RecipientType;
  beneficiaryId?: number;
}

export interface UserFilter {
  role?: UserRole;
  active?: boolean;
}

export interface HelpFilter {
  type?: HelpContentType;
  all?: boolean;
}

export interface AuditFilter {
  entity?: string;
  entityId?: string;
  start?: string;
  end?: string;
}

export interface DashboardFilter {
  start?: string;
  end?: string;
  type?: EquipmentType;
}

export interface ReportRequest {
  type: ReportType;
  format: ReportFormat;
  start?: string;
  end?: string;
  equipmentType?: EquipmentType;
}
