import type {
  AuditLogResponse,
  EquipmentTypeResponse,
  HelpAudience,
  HelpContentResponse,
  HelpContentType,
  SystemParameterResponse,
  UserResponse,
  UserRole,
} from '@/types/api';
import {
  AUDIT_ACTION_LABEL,
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_LABEL,
  HELP_CONTENT_TYPE_LABEL,
  USER_ROLE_LABEL,
} from '@/types/api';
import { MOCK_USERS } from '@/mocks/auth.mock';
import { isoDateTimeFromToday } from '@/mocks/data/dates';

const EXTRA_USERS: {
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  active: boolean;
}[] = [
  {
    username: 'joana.voluntaria',
    fullName: 'Joana Prestes',
    email: 'joana.prestes@lions.org',
    role: 'ROLE_OPERATOR',
    active: true,
  },
  {
    username: 'carlos.antigo',
    fullName: 'Carlos Weber',
    email: 'carlos.weber@lions.org',
    role: 'ROLE_OPERATOR',
    active: false,
  },
];

export function createSeedUsers(today: Date = new Date()): UserResponse[] {
  const base = MOCK_USERS.map((u) => ({ ...u, active: true }));
  return [...base, ...EXTRA_USERS].map((u, index) => ({
    id: index + 1,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    roleDescription: USER_ROLE_LABEL[u.role],
    active: u.active,
    lastLoginAt: u.active ? isoDateTimeFromToday(-index, '08:30:00', today) : null,
    createdAt: isoDateTimeFromToday(-380 + index * 30, '09:00:00', today),
    updatedAt: isoDateTimeFromToday(-380 + index * 30, '09:00:00', today),
  }));
}

export const PARAMETER_SEEDS: [string, string, string][] = [
  ['loan.default-days', '30', 'Prazo padrão do empréstimo, em dias (RN18).'],
  [
    'loan.max-active-per-beneficiary',
    '2',
    'Máximo de empréstimos em aberto por beneficiário (RN19).',
  ],
  ['loan.max-renewals', '2', 'Máximo de renovações por empréstimo (RN23).'],
  [
    'loan.renewal-window-days',
    '7',
    'Renovação liberada a partir de quantos dias antes do vencimento (RN23).',
  ],
  ['loan.default-escalation-days', '30', 'Dias de atraso para registrar inadimplência (RN27).'],
  [
    'waitlist.reservation-hours',
    '48',
    'Validade da reserva para o primeiro da fila, em horas (RN32).',
  ],
  [
    'waitlist.max-consecutive-expirations',
    '2',
    'Reservas expiradas seguidas até sair da fila (RN33).',
  ],
  [
    'maintenance.preventive-months',
    '12',
    'Meses desde a última manutenção para pedir preventiva (RN39).',
  ],
  [
    'maintenance.preventive-loan-cycles',
    '10',
    'Ciclos de empréstimo para pedir preventiva (RN39).',
  ],
  ['notification.max-attempts', '3', 'Tentativas de envio antes do contato manual (RN48).'],
  [
    'notification.overdue-interval-days',
    '3',
    'Intervalo entre os avisos de atraso, em dias (RN46).',
  ],
  ['report.default-period-days', '30', 'Período padrão dos relatórios, em dias (RN45).'],
];

export function createSeedParameters(): SystemParameterResponse[] {
  return PARAMETER_SEEDS.map(([key, value, description]) => ({
    key,
    value,
    defaultValue: value,
    description,
    customized: false,
    updatedBy: null,
    updatedAt: null,
  }));
}

export function createSeedEquipmentTypes(today: Date = new Date()): EquipmentTypeResponse[] {
  return EQUIPMENT_TYPES.map((code) => {
    const custom = code === 'OUTROS';
    return {
      code,
      description: EQUIPMENT_TYPE_LABEL[code],
      loanDays: custom ? 60 : null,
      effectiveLoanDays: custom ? 60 : 30,
      updatedBy: custom ? 'admin' : null,
      updatedAt: custom ? isoDateTimeFromToday(-90, '10:00:00', today) : null,
    };
  });
}

const STAFF: HelpAudience[] = ['ADMIN', 'OPERADOR'];
const LOGGED: HelpAudience[] = ['ADMIN', 'OPERADOR', 'CONSULTA'];

const HELP: [HelpContentType, string, string, string, HelpAudience[], boolean?][] = [
  [
    'ONBOARDING',
    'Bem-vindo ao Banco Ortopédico',
    'O sistema organiza o acervo de equipamentos do Lions Clube: cadastro, empréstimos, devoluções, fila de espera e manutenções.\nUse o menu à esquerda para navegar. O painel inicial mostra os números do acervo em tempo real.',
    'inicio boas-vindas painel menu',
    [...LOGGED],
  ],
  [
    'ONBOARDING',
    'Primeiros passos do operador',
    '1. Cadastre o beneficiário (com o consentimento LGPD).\n2. Registre o empréstimo escolhendo um item disponível.\n3. Gere o termo em PDF e registre a assinatura.\n4. Na devolução, informe a condição do item: com avaria ele vai direto para a manutenção.',
    'operador primeiros passos emprestimo termo',
    [...STAFF],
  ],
  [
    'ONBOARDING',
    'Primeiros passos do administrador',
    'Além do trabalho do operador, o administrador cria usuários, dá baixa em equipamentos, encerra manutenções, define prioridades na fila e ajusta os parâmetros (prazos, limites) em Configurações.',
    'administrador usuarios parametros baixa',
    ['ADMIN'],
  ],
  [
    'ONBOARDING',
    'Primeiros passos do perfil Consulta',
    'O perfil Consulta acompanha o painel, o estoque e os relatórios. Dados pessoais dos beneficiários aparecem mascarados (LGPD).',
    'consulta relatorios painel lgpd',
    ['CONSULTA'],
  ],
  [
    'TUTORIAL',
    'Como registrar um empréstimo',
    'Em Empréstimos, clique em "Novo empréstimo", busque o beneficiário pelo nome ou CPF e escolha um equipamento disponível (ou reservado para ele na fila). O empréstimo nasce pendente de assinatura: baixe o termo, colete a assinatura e registre-a para ativar.',
    'emprestimo novo registrar termo assinatura',
    [...STAFF],
  ],
  [
    'TUTORIAL',
    'Como registrar a devolução',
    'Abra o empréstimo e use "Registrar devolução". Escolha a condição: em bom estado o item volta a ficar disponível (e é reservado para o primeiro da fila); com avaria abre manutenção corretiva e uma ocorrência para o beneficiário.',
    'devolucao devolver condicao avaria',
    [...STAFF],
  ],
  [
    'TUTORIAL',
    'Como ler o QR Code de um equipamento',
    'No Estoque, toque em "Ler QR Code" e aponte a câmera para a etiqueta. Se a câmera não estiver disponível, digite o número de patrimônio. O sistema abre o equipamento com as operações possíveis.',
    'qr code camera etiqueta patrimonio leitura',
    [...LOGGED],
  ],
  [
    'TUTORIAL',
    'Como gerar relatórios',
    'Em Relatórios, escolha o tipo (inventário, empréstimos, assistidos ou manutenções), o período e o formato (PDF ou CSV para Excel). Toda exportação fica registrada na auditoria.',
    'relatorio exportar pdf csv excel',
    [...LOGGED],
  ],
  [
    'DICA',
    'Renovação a partir de 7 dias antes do vencimento',
    'A renovação só é liberada na semana do vencimento, para empréstimos sem atraso e quando não há fila para o tipo de equipamento. São no máximo 2 renovações.',
    'renovar renovacao prazo',
    [...STAFF],
  ],
  [
    'DICA',
    'Imprima a etiqueta logo após o cadastro',
    'Depois de cadastrar o equipamento, imprima o QR Code e cole no item. Assim qualquer voluntário encontra o cadastro em segundos.',
    'etiqueta qr imprimir cadastro',
    [...STAFF],
  ],
  [
    'DICA',
    'Modo escuro',
    'Use o botão de lua no topo da tela para alternar entre os temas claro e escuro.',
    'tema escuro claro',
    [...LOGGED],
  ],
  [
    'FAQ',
    'O empréstimo é gratuito?',
    'Sim. Os equipamentos do Banco Ortopédico são emprestados gratuitamente pelo Lions Clube.',
    'gratuito preco custo pagar',
    ['PUBLICO'],
  ],
  [
    'FAQ',
    'Qual o prazo do empréstimo?',
    'O prazo padrão é de 30 dias e pode ser renovado até 2 vezes, a partir de 7 dias antes do vencimento.',
    'prazo dias quanto tempo',
    ['PUBLICO'],
  ],
  [
    'FAQ',
    'Como faço para renovar?',
    'Fale com o Lions Clube pelo WhatsApp ou compareça à sede com o número de patrimônio do equipamento (na etiqueta).',
    'renovar renovacao',
    ['PUBLICO'],
  ],
  [
    'FAQ',
    'O que acontece se o equipamento voltar com defeito?',
    'O item vai para manutenção e é registrada uma ocorrência. Enquanto ela estiver aberta, novos empréstimos para o beneficiário ficam bloqueados.',
    'defeito quebrado avaria dano',
    ['PUBLICO'],
  ],
  [
    'FAQ',
    'Por que não vejo os dados pessoais dos beneficiários?',
    'Pela LGPD, o perfil Consulta vê nome, CPF, endereço e telefone mascarados.',
    'lgpd dados pessoais mascarado',
    ['CONSULTA'],
  ],
  [
    'FAQ',
    'Posso pedir mais de um equipamento?',
    'Sim, até 2 empréstimos em aberto, sendo no máximo 1 de cada tipo.',
    'mais de um limite quantidade',
    ['PUBLICO'],
    false,
  ],
];

export function createSeedHelp(today: Date = new Date()): HelpContentResponse[] {
  return HELP.map(([type, title, content, keywords, audiences, active], index) => ({
    id: index + 1,
    type,
    typeDescription: HELP_CONTENT_TYPE_LABEL[type],
    title,
    content,
    keywords,
    audiences,
    displayOrder: index + 1,
    active: active ?? true,
    createdAt: isoDateTimeFromToday(-200, '10:00:00', today),
    updatedAt: isoDateTimeFromToday(-200, '10:00:00', today),
  }));
}

export function createSeedAudit(today: Date = new Date()): AuditLogResponse[] {
  const entry = (
    id: number,
    entityName: string,
    entityId: string | null,
    action: AuditLogResponse['action'],
    username: string | null,
    daysAgo: number,
    time: string,
    details: Record<string, unknown>,
    originRule: string | null = null,
  ): AuditLogResponse => ({
    id,
    entityName,
    entityId,
    action,
    actionDescription: AUDIT_ACTION_LABEL[action],
    username,
    automatic: username === 'sistema',
    originRule,
    details,
    occurredAt: isoDateTimeFromToday(-daysAgo, time, today),
  });
  return [
    entry(6, 'User', '1', 'LOGIN', 'admin', 0, '08:30:00', {}),
    entry(
      5,
      'Loan',
      '1',
      'STATUS_CHANGE',
      'sistema',
      0,
      '01:00:00',
      {
        status: { old: 'ATIVO', new: 'ATRASADO' },
      },
      'RN27',
    ),
    entry(
      4,
      'WaitlistEntry',
      '1',
      'STATUS_CHANGE',
      'sistema',
      0,
      '08:00:00',
      {
        status: 'RESERVADO',
        equipmentId: 4,
      },
      'RN32',
    ),
    entry(
      3,
      'Report',
      null,
      'EXPORT',
      'consulta',
      2,
      '17:10:00',
      {
        type: 'INVENTARIO',
        format: 'PDF',
      },
      'RN44',
    ),
    entry(2, 'Loan', '7', 'CREATE', 'operador', 10, '10:15:00', {
      beneficiaryId: 7,
      equipmentId: 15,
    }),
    entry(1, 'Equipment', '6', 'STATUS_CHANGE', 'operador', 3, '09:15:00', {
      status: { old: 'DISPONIVEL', new: 'EM_MANUTENCAO' },
    }),
  ];
}
