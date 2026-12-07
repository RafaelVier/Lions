import { useState, type FormEvent } from 'react';
import { LogOut } from 'lucide-react';
import { errorMessage } from '@/api/errors';
import { Alert, Button, Card, DetailList, PageHeader, PasswordField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthContext';
import { useAppMutation } from '@/hooks/useAppMutation';
import { STRONG_PASSWORD_HINT, isStrongPassword } from '@/lib/password';
import { userService } from '@/services/admin.service';
import { USER_ROLE_LABEL } from '@/types/api';

// RF01/RN57: dados do próprio acesso e troca de senha.
export function AccountPage() {
  const { session, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const errors = {
    current: !current ? 'Informe a senha atual.' : undefined,
    next: !isStrongPassword(next)
      ? STRONG_PASSWORD_HINT
      : next === current
        ? 'A nova senha deve ser diferente da atual.'
        : undefined,
    confirm: confirm !== next ? 'As senhas não conferem.' : undefined,
  };
  const mutation = useAppMutation({
    mutationFn: () =>
      userService.changeOwnPassword({ currentPassword: current, newPassword: next }),
    onSuccess: () => {
      setCurrent('');
      setNext('');
      setConfirm('');
      setSubmitted(false);
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!Object.values(errors).some(Boolean)) mutation.mutate();
  };

  return (
    <>
      <PageHeader title="Minha conta" description="Seus dados de acesso e a troca de senha." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-bold text-ink">Acesso</h2>
          <DetailList
            columns={1}
            items={[
              { label: 'Usuário', value: session?.username },
              { label: 'E-mail', value: session?.email },
              { label: 'Perfil', value: session ? USER_ROLE_LABEL[session.role] : null },
            ]}
          />
          <p className="text-xs text-muted-fg">A sessão termina depois de 30 minutos sem uso.</p>
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() => void logout()}
            iconLeft={<LogOut className="size-4" />}
          >
            Sair
          </Button>
        </Card>
        <Card>
          <form noValidate onSubmit={submit} className="flex flex-col gap-4">
            <h2 className="text-lg font-bold text-ink">Trocar senha</h2>
            <PasswordField
              label="Senha atual"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              error={submitted ? errors.current : undefined}
            />
            <PasswordField
              label="Nova senha"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              error={submitted ? errors.next : undefined}
            />
            <PasswordField
              label="Confirme a nova senha"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={submitted ? errors.confirm : undefined}
            />
            <p className="text-xs text-muted-fg">{STRONG_PASSWORD_HINT}</p>
            {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
            {mutation.isSuccess && <Alert tone="success">Senha alterada.</Alert>}
            <Button type="submit" className="w-fit" loading={mutation.isPending}>
              Trocar senha
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
