import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, Menu, Moon, Search, Sun } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { notificationService } from '@/services/admin.service';

const ICON_BUTTON =
  'relative flex size-9 items-center justify-center rounded-lg text-muted-fg transition hover:bg-field hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

// Sino do topo: contatos manuais pendentes (RF12), só para quem pode tratá-los.
function NotificationsLink() {
  const query = useQuery({
    queryKey: ['notifications', 'manual'],
    queryFn: notificationService.manualContacts,
    refetchInterval: 120_000,
  });
  const count = query.data?.length ?? 0;
  return (
    <Link
      to="/notificacoes"
      aria-label={count > 0 ? `Notificações: ${count} contato(s) pendente(s)` : 'Notificações'}
      className={ICON_BUTTON}
    >
      <Bell aria-hidden="true" className="size-5" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-on-primary"
        >
          {count}
        </span>
      )}
    </Link>
  );
}

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { session, hasRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const initial = (session?.username ?? '?').charAt(0).toUpperCase();
  const staff = hasRole('ROLE_ADMIN', 'ROLE_OPERATOR');

  // a busca do topo procura no estoque (patrimônio, tipo ou observação)
  const search = (event: FormEvent) => {
    event.preventDefault();
    const value = term.trim();
    navigate(value ? `/estoque?busca=${encodeURIComponent(value)}` : '/estoque');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface px-4 lg:px-8">
      <button
        type="button"
        aria-label="Abrir menu"
        onClick={onOpenMenu}
        className={`${ICON_BUTTON} lg:hidden`}
      >
        <Menu aria-hidden="true" className="size-5" />
      </button>

      <form role="search" onSubmit={search} className="relative hidden max-w-md flex-1 lg:block">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
        />
        <input
          type="search"
          aria-label="Buscar"
          placeholder="Buscar por patrimônio, tipo ou item..."
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          className="h-10 w-full rounded-lg bg-field pl-9 pr-3 text-sm text-ink placeholder:text-muted-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </form>
      <Link to="/estoque" aria-label="Buscar no estoque" className={`${ICON_BUTTON} lg:hidden`}>
        <Search aria-hidden="true" className="size-5" />
      </Link>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success-fg sm:inline-flex">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
          Distrito LD-1
        </span>
        {staff && <NotificationsLink />}
        <button
          type="button"
          aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
          onClick={toggleTheme}
          className={ICON_BUTTON}
        >
          {theme === 'dark' ? (
            <Sun aria-hidden="true" className="size-5" />
          ) : (
            <Moon aria-hidden="true" className="size-5" />
          )}
        </button>
        <Link
          to="/conta"
          aria-label="Minha conta"
          className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {initial}
        </Link>
      </div>
    </header>
  );
}
