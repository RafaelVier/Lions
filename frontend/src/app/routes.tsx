import type { ReactNode } from 'react';
import type { RouteObject } from 'react-router';
import { NotFoundPage } from '@/app/NotFoundPage';
import { AppLayout } from '@/components/layout/AppLayout';
import { AccountPage } from '@/features/account/AccountPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { RequireRole } from '@/features/auth/RequireRole';
import { BeneficiariesPage } from '@/features/beneficiaries/BeneficiariesPage';
import { BeneficiaryDetailPage } from '@/features/beneficiaries/BeneficiaryDetailPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { EquipmentDetailPage } from '@/features/equipment/EquipmentDetailPage';
import { EquipmentListPage } from '@/features/equipment/EquipmentListPage';
import { EquipmentNewPage } from '@/features/equipment/EquipmentNewPage';
import { HelpPage } from '@/features/help/HelpPage';
import { LoansPage } from '@/features/loans/LoansPage';
import { MaintenancePage } from '@/features/maintenance/MaintenancePage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { UsersPage } from '@/features/users/UsersPage';
import { WaitlistPage } from '@/features/waitlist/WaitlistPage';
import type { UserRole } from '@/types/api';

// RN01: o perfil Consulta só lê painel, estoque e relatórios; o resto é da equipe.
const STAFF: UserRole[] = ['ROLE_ADMIN', 'ROLE_OPERATOR'];
const ADMIN: UserRole[] = ['ROLE_ADMIN'];

function only(roles: UserRole[], page: ReactNode) {
  return <RequireRole roles={roles}>{page}</RequireRole>;
}

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'estoque', element: <EquipmentListPage /> },
      { path: 'estoque/novo', element: only(STAFF, <EquipmentNewPage />) },
      { path: 'estoque/:patrimonio', element: <EquipmentDetailPage /> },
      { path: 'emprestimos', element: only(STAFF, <LoansPage />) },
      { path: 'manutencoes', element: only(STAFF, <MaintenancePage />) },
      { path: 'relatorios', element: <ReportsPage /> },
      { path: 'beneficiarios', element: only(STAFF, <BeneficiariesPage />) },
      { path: 'beneficiarios/:id', element: only(STAFF, <BeneficiaryDetailPage />) },
      { path: 'fila', element: only(STAFF, <WaitlistPage />) },
      { path: 'notificacoes', element: only(STAFF, <NotificationsPage />) },
      { path: 'usuarios', element: only(ADMIN, <UsersPage />) },
      { path: 'configuracoes', element: only(ADMIN, <SettingsPage />) },
      { path: 'conta', element: <AccountPage /> },
      { path: 'ajuda', element: <HelpPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
