import { useAuth } from '@/features/auth/AuthContext';

// RN01: Administrador faz tudo; Operador cuida do dia a dia; Consulta só lê painel, estoque e relatórios.
export function usePermissions() {
  const { session, hasRole } = useAuth();
  return {
    username: session?.username ?? null,
    isAdmin: hasRole('ROLE_ADMIN'),
    isStaff: hasRole('ROLE_ADMIN', 'ROLE_OPERATOR'),
    isViewer: hasRole('ROLE_VIEWER'),
  };
}
