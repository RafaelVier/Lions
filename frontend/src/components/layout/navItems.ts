import {
  Archive,
  CircleHelp,
  ClipboardList,
  FileBarChart,
  HandHeart,
  LayoutGrid,
  PlusCircle,
  Repeat,
  Settings,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '@/types/api';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: UserRole[];
  section: 'main' | 'footer';
  isActive?(pathname: string): boolean;
}

const STAFF: UserRole[] = ['ROLE_ADMIN', 'ROLE_OPERATOR'];
const ADMIN: UserRole[] = ['ROLE_ADMIN'];

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Início', icon: LayoutGrid, section: 'main', isActive: (p) => p === '/' },
  {
    to: '/estoque',
    label: 'Estoque',
    icon: Archive,
    section: 'main',
    isActive: (p) => p !== '/estoque/novo' && (p === '/estoque' || p.startsWith('/estoque/')),
  },
  { to: '/estoque/novo', label: 'Novo Item', icon: PlusCircle, roles: STAFF, section: 'main' },
  { to: '/emprestimos', label: 'Empréstimos', icon: Repeat, roles: STAFF, section: 'main' },
  { to: '/manutencoes', label: 'Manutenções', icon: Wrench, roles: STAFF, section: 'main' },
  { to: '/relatorios', label: 'Relatórios', icon: FileBarChart, section: 'main' },
  {
    to: '/beneficiarios',
    label: 'Beneficiários',
    icon: HandHeart,
    roles: STAFF,
    section: 'main',
    isActive: (p) => p === '/beneficiarios' || p.startsWith('/beneficiarios/'),
  },
  { to: '/fila', label: 'Fila de espera', icon: ClipboardList, roles: STAFF, section: 'main' },
  { to: '/usuarios', label: 'Usuários', icon: Users, roles: ADMIN, section: 'main' },
  { to: '/configuracoes', label: 'Configurações', icon: Settings, roles: ADMIN, section: 'main' },
  { to: '/ajuda', label: 'Ajuda', icon: CircleHelp, section: 'footer' },
];
