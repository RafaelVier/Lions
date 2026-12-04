import type { BeneficiaryResponse, NotificationChannel } from '@/types/api';
import { maskCpf } from '@/lib/format';
import { isoDateFromToday, isoDateTimeFromToday } from '@/mocks/data/dates';

// Dígitos verificadores calculados: os CPFs de exemplo passam na validação (RN04), mas são fictícios.
export function cpfFromBase(base9: string): string {
  const digits = base9.split('').map(Number);
  for (const length of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += digits[i] * (length + 1 - i);
    const rest = (sum * 10) % 11;
    digits.push(rest === 10 ? 0 : rest);
  }
  const d = digits.join('');
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

interface Guardian {
  name: string;
  base: string;
  phone: string;
  relationship: string;
}

interface BeneficiarySeed {
  name: string;
  base: string;
  birth: string; // YYYY-MM-DD; com "-" na frente: anos atrás (menores de idade)
  phone: string;
  street: string;
  number: string;
  neighborhood: string;
  alternative: [string, string, string];
  channels: NotificationChannel[];
  guardian?: Guardian;
  incapable?: boolean;
  inactive?: string;
  notes?: string;
}

// 1 a 10 aparecem nos empréstimos (mocks/data/loans.ts); 11 a 15 na fila; 16 é menor de idade;
// 17 está inativo.
const SEEDS: BeneficiarySeed[] = [
  {
    name: 'Maria das Dores Silveira',
    base: '381940275',
    birth: '1946-03-12',
    phone: '(45) 99912-3401',
    street: 'Rua Argentina',
    number: '1120',
    neighborhood: 'Centro',
    alternative: ['Rosângela Silveira', '(45) 99877-1020', 'Filha'],
    channels: ['WHATSAPP'],
  },
  {
    name: 'José Antônio Brandão',
    base: '274913508',
    birth: '1952-07-30',
    phone: '(45) 99845-2290',
    street: 'Rua Paraná',
    number: '455',
    neighborhood: 'Jardim Irene',
    alternative: ['Mário Brandão', '(45) 99901-4433', 'Irmão'],
    channels: ['WHATSAPP', 'SMS'],
  },
  {
    name: 'Helena Moraes Duarte',
    base: '519027364',
    birth: '1939-11-02',
    phone: '(45) 99733-0812',
    street: 'Avenida Brasília',
    number: '2010',
    neighborhood: 'Cidade Alta',
    alternative: ['Paulo Duarte', '(45) 99102-7788', 'Filho'],
    channels: ['SMS'],
  },
  {
    name: 'Carlos Eduardo Pacheco',
    base: '602385147',
    birth: '1968-05-21',
    phone: '(45) 99654-1209',
    street: 'Rua Rio Grande do Sul',
    number: '78',
    neighborhood: 'Condá',
    alternative: ['Sandra Pacheco', '(45) 99876-0011', 'Esposa'],
    channels: ['WHATSAPP', 'EMAIL'],
  },
  {
    name: 'Lúcia Helena Ferraz',
    base: '147258036',
    birth: '1958-09-14',
    phone: '(45) 99543-7765',
    street: 'Rua Santa Catarina',
    number: '903',
    neighborhood: 'Ipê',
    alternative: ['Fernanda Ferraz', '(45) 99211-4545', 'Filha'],
    channels: ['WHATSAPP'],
  },
  {
    name: 'Antônio Carlos Medeiros',
    base: '963852741',
    birth: '1949-01-08',
    phone: '(45) 99432-1100',
    street: 'Rua Bahia',
    number: '321',
    neighborhood: 'Belo Horizonte',
    alternative: ['Clarice Medeiros', '(45) 99654-9898', 'Esposa'],
    channels: ['WHATSAPP'],
  },
  {
    name: 'Rosa Maria Tavares',
    base: '258369147',
    birth: '1955-12-25',
    phone: '(45) 99321-8080',
    street: 'Rua Pernambuco',
    number: '67',
    neighborhood: 'Panorama',
    alternative: ['Lucas Tavares', '(45) 99777-2323', 'Neto'],
    channels: ['WHATSAPP', 'SMS'],
  },
  {
    name: 'Paulo Roberto Camargo',
    base: '741852963',
    birth: '1972-04-03',
    phone: '(45) 99210-5656',
    street: 'Rua Minas Gerais',
    number: '1500',
    neighborhood: 'Centro',
    alternative: ['Denise Camargo', '(45) 99333-4747', 'Esposa'],
    channels: ['EMAIL'],
  },
  {
    name: 'Ana Beatriz Lacerda',
    base: '852963741',
    birth: '1980-06-17',
    phone: '(45) 99109-3434',
    street: 'Rua Goiás',
    number: '12',
    neighborhood: 'Jardim Irene',
    alternative: ['Marcos Lacerda', '(45) 99444-5656', 'Marido'],
    channels: ['WHATSAPP'],
  },
  {
    name: 'Sebastião Nogueira Prado',
    base: '369258147',
    birth: '1944-02-28',
    phone: '(45) 99008-7171',
    street: 'Rua Espírito Santo',
    number: '840',
    neighborhood: 'Condá',
    alternative: ['Iolanda Prado', '(45) 99555-6767', 'Filha'],
    channels: ['SMS'],
  },
  {
    name: 'Joana Ribeiro Matos',
    base: '135792468',
    birth: '1951-10-10',
    phone: '(45) 98877-1212',
    street: 'Rua Alagoas',
    number: '230',
    neighborhood: 'Ipê',
    alternative: ['Tiago Matos', '(45) 99666-7878', 'Filho'],
    channels: ['WHATSAPP'],
  },
  {
    name: 'Francisco de Assis Lima',
    base: '246813579',
    birth: '1947-08-04',
    phone: '(45) 98766-2323',
    street: 'Rua Sergipe',
    number: '1010',
    neighborhood: 'Cidade Alta',
    alternative: ['Benedita Lima', '(45) 99777-8989', 'Esposa'],
    channels: ['SMS'],
  },
  {
    name: 'Terezinha Gomes Vieira',
    base: '975318642',
    birth: '1941-04-19',
    phone: '(45) 98655-3434',
    street: 'Rua Ceará',
    number: '58',
    neighborhood: 'Centro',
    alternative: ['Regina Vieira', '(45) 99888-9090', 'Filha'],
    channels: ['WHATSAPP'],
  },
  {
    name: 'Valdir Antunes Rocha',
    base: '864297531',
    birth: '1963-03-22',
    phone: '(45) 98544-4545',
    street: 'Rua Piauí',
    number: '415',
    neighborhood: 'Belo Horizonte',
    alternative: ['Neusa Rocha', '(45) 99999-0101', 'Esposa'],
    channels: ['WHATSAPP', 'EMAIL'],
  },
  {
    name: 'Marlene Souza Kruger',
    base: '753186429',
    birth: '1957-07-07',
    phone: '(45) 98433-5656',
    street: 'Rua Maranhão',
    number: '99',
    neighborhood: 'Panorama',
    alternative: ['Eduardo Kruger', '(45) 99000-1212', 'Filho'],
    channels: ['WHATSAPP'],
    notes: 'Recuperação de AVC; precisa de cadeira com apoio de cabeça.',
  },
  {
    name: 'Pedro Henrique Bortolini',
    base: '642975318',
    birth: '-12',
    phone: '(45) 98322-6767',
    street: 'Rua Amazonas',
    number: '702',
    neighborhood: 'Jardim Irene',
    alternative: ['Roberto Bortolini', '(45) 99111-2323', 'Pai'],
    channels: ['WHATSAPP'],
    guardian: {
      name: 'Cláudia Bortolini',
      base: '531864297',
      phone: '(45) 98322-6767',
      relationship: 'Mãe',
    },
  },
  {
    name: 'Osvaldo Pereira Dias',
    base: '418529637',
    birth: '1950-09-30',
    phone: '(45) 98211-7878',
    street: 'Rua Tocantins',
    number: '1300',
    neighborhood: 'Condá',
    alternative: ['Laura Dias', '(45) 99222-3434', 'Filha'],
    channels: ['SMS'],
    inactive: 'Mudou-se para outra cidade.',
  },
];

function ageOn(birth: string, today: Date): number {
  const [y, m, d] = birth.split('-').map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age;
}

export function createSeedBeneficiaries(today: Date = new Date()): BeneficiaryResponse[] {
  return SEEDS.map((seed, index) => {
    const birthDate = seed.birth.startsWith('-')
      ? isoDateFromToday(-Number(seed.birth.slice(1)) * 365 - 40, today)
      : seed.birth;
    const age = ageOn(birthDate, today);
    const minor = age < 18;
    const requiresLegalGuardian = minor || seed.incapable === true;
    const cpf = cpfFromBase(seed.base);
    const createdAt = isoDateTimeFromToday(-300 + index * 12, '10:00:00', today);
    const slug = seed.name.split(' ')[0].toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    return {
      id: index + 1,
      fullName: seed.name,
      cpf,
      maskedCpf: maskCpf(cpf),
      birthDate,
      age,
      minor,
      requiresLegalGuardian,
      phone: seed.phone,
      email: seed.channels.includes('EMAIL') ? `${slug}${index + 1}@exemplo.com.br` : null,
      cep: '85884-000',
      street: seed.street,
      number: seed.number,
      complement: null,
      neighborhood: seed.neighborhood,
      city: 'Medianeira',
      state: 'PR',
      alternativeContactName: seed.alternative[0],
      alternativeContactPhone: seed.alternative[1],
      alternativeContactRelationship: seed.alternative[2],
      legallyIncapable: seed.incapable === true,
      legalGuardianName: seed.guardian?.name ?? null,
      legalGuardianCpf: seed.guardian ? cpfFromBase(seed.guardian.base) : null,
      legalGuardianPhone: seed.guardian?.phone ?? null,
      legalGuardianEmail: null,
      legalGuardianRelationship: seed.guardian?.relationship ?? null,
      consentGranted: true,
      consentTimestamp: createdAt,
      consentGivenBy: seed.guardian?.name ?? seed.name,
      notificationChannels: seed.channels,
      active: seed.inactive === undefined,
      inactivatedAt: seed.inactive ? isoDateTimeFromToday(-15, '16:20:00', today) : null,
      inactivationReason: seed.inactive ?? null,
      anonymized: false,
      anonymizedAt: null,
      notes: seed.notes ?? null,
      createdAt,
      updatedAt: createdAt,
    };
  });
}
