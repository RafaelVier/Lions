import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, UserCog } from 'lucide-react';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
  PasswordField,
  SelectField,
  Table,
  Td,
  TextField,
  Th,
  Tr,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { formatDateTime } from '@/lib/format';
import { STRONG_PASSWORD_HINT, isStrongPassword } from '@/lib/password';
import { userService } from '@/services/admin.service';
import type { UserResponse, UserRole } from '@/types/api';
import { USER_ROLES, USER_ROLE_LABEL } from '@/types/api';

const USERNAME = /^[A-Za-z0-9._-]{3,50}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLE_OPTIONS = USER_ROLES.map((r) => ({ value: r, label: USER_ROLE_LABEL[r] }));

function CreateDialog({ onClose }: { onClose(): void }) {
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('ROLE_OPERATOR');
  const [submitted, setSubmitted] = useState(false);
  const errors = {
    username: !USERNAME.test(username)
      ? 'De 3 a 50 caracteres: letras, números, ponto, hífen ou sublinhado.'
      : undefined,
    email: !EMAIL.test(email.trim()) ? 'Informe um e-mail válido.' : undefined,
    password: !isStrongPassword(password) ? STRONG_PASSWORD_HINT : undefined,
  };
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      userService.create({
        username,
        fullName: fullName.trim() || null,
        email: email.trim(),
        password,
        role,
      }),
    onSuccess: onClose,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!Object.values(errors).some(Boolean)) mutation.mutate();
  };
  return (
    <Modal
      open
      title="Novo usuário"
      description="Só o administrador cria acessos (RN02)."
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Usuário"
            autoComplete="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={submitted ? errors.username : undefined}
          />
          <SelectField
            label="Perfil"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            options={ROLE_OPTIONS}
          />
        </div>
        <TextField
          label="Nome completo"
          value={fullName}
          maxLength={120}
          onChange={(e) => setFullName(e.target.value)}
        />
        <TextField
          label="E-mail"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={submitted ? errors.email : undefined}
        />
        <PasswordField
          label="Senha inicial"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={submitted ? errors.password : undefined}
        />
        <p className="text-xs text-muted-fg">{STRONG_PASSWORD_HINT}</p>
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Criar usuário
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EditDialog({ user, onClose }: { user: UserResponse; onClose(): void }) {
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email);
  const [submitted, setSubmitted] = useState(false);
  const invalidEmail = !EMAIL.test(email.trim());
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      userService.update(user.id, { fullName: fullName.trim() || null, email: email.trim() }),
    onSuccess: onClose,
  });
  return (
    <Modal open title={`Editar ${user.username}`} onClose={onClose} size="sm">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(true);
          if (!invalidEmail) mutation.mutate();
        }}
        className="flex flex-col gap-4"
      >
        <TextField
          label="Nome completo"
          value={fullName}
          maxLength={120}
          onChange={(e) => setFullName(e.target.value)}
        />
        <TextField
          label="E-mail"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={submitted && invalidEmail ? 'Informe um e-mail válido.' : undefined}
        />
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Salvar
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function RoleDialog({ user, onClose }: { user: UserResponse; onClose(): void }) {
  const [role, setRole] = useState<UserRole>(user.role);
  const mutation = useRefreshingMutation({
    mutationFn: () => userService.changeRole(user.id, role),
    onSuccess: onClose,
  });
  return (
    <Modal
      open
      title={`Perfil de ${user.username}`}
      description="Define o que o usuário pode fazer no sistema."
      onClose={onClose}
      size="sm"
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="flex flex-col gap-4"
      >
        <SelectField
          label="Perfil"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole)}
          options={ROLE_OPTIONS}
        />
        <ul className="list-disc pl-4 text-xs text-muted-fg">
          <li>
            Administrador: tudo, inclusive usuários, baixas, parâmetros e encerramento de
            manutenção.
          </li>
          <li>Operador: beneficiários, empréstimos, devoluções, fila e manutenções.</li>
          <li>Consulta: só painel, estoque e relatórios, com dados pessoais mascarados.</li>
        </ul>
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending} disabled={role === user.role}>
            Alterar perfil
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordDialog({ user, onClose }: { user: UserResponse; onClose(): void }) {
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const weak = !isStrongPassword(password);
  const mutation = useRefreshingMutation({
    mutationFn: () => userService.resetPassword(user.id, password),
    onSuccess: onClose,
  });
  return (
    <Modal
      open
      title={`Redefinir senha de ${user.username}`}
      description="Passe a nova senha ao usuário por um canal seguro."
      onClose={onClose}
      size="sm"
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(true);
          if (!weak) mutation.mutate();
        }}
        className="flex flex-col gap-4"
      >
        <PasswordField
          label="Nova senha"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={submitted && weak ? STRONG_PASSWORD_HINT : undefined}
        />
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Redefinir senha
          </Button>
        </div>
      </form>
    </Modal>
  );
}

type Action = { kind: 'edit' | 'role' | 'password' | 'toggle'; user: UserResponse };

// RF01: cadastro, edição, perfis (permissões) e inativação de usuários — só Administrador.
export function UsersPage() {
  const { username } = usePermissions();
  const [role, setRole] = useState<UserRole | ''>('');
  const [active, setActive] = useState<'todos' | 'ativos' | 'inativos'>('todos');
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const close = () => setAction(null);
  const query = useQuery({
    queryKey: ['users', { role, active }],
    queryFn: () =>
      userService.list({
        role: role || undefined,
        active: active === 'todos' ? undefined : active === 'ativos',
      }),
  });
  const toggle = useRefreshingMutation({
    mutationFn: (user: UserResponse) => userService.setActive(user.id, !user.active),
    onSuccess: close,
  });

  return (
    <>
      <PageHeader
        title="Usuários"
        description="Quem acessa o sistema e o que cada um pode fazer. Usuários nunca são apagados, só inativados."
        actions={
          <Button onClick={() => setCreating(true)} iconLeft={<Plus className="size-4" />}>
            Novo usuário
          </Button>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <SelectField
          label="Perfil"
          value={role}
          placeholder="Todos"
          onChange={(e) => setRole(e.target.value as UserRole | '')}
          options={ROLE_OPTIONS}
        />
        <SelectField
          label="Situação"
          value={active}
          onChange={(e) => setActive(e.target.value as 'todos' | 'ativos' | 'inativos')}
          options={[
            { value: 'todos', label: 'Todos' },
            { value: 'ativos', label: 'Ativos' },
            { value: 'inativos', label: 'Inativos' },
          ]}
        />
      </div>
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && <EmptyState title="Nenhum usuário encontrado" />}
      {query.data && query.data.length > 0 && (
        <Table caption="Usuários do sistema" minWidth={900}>
          <thead>
            <tr>
              <Th>Usuário</Th>
              <Th>E-mail</Th>
              <Th>Perfil</Th>
              <Th>Situação</Th>
              <Th>Último acesso</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {query.data.map((u) => {
              const self = u.username === username;
              return (
                <Tr key={u.id}>
                  <Td>
                    <span className="font-semibold">{u.username}</span>
                    {self && <span className="ml-1 text-xs text-muted-fg">(você)</span>}
                    <span className="block text-xs text-muted-fg">{u.fullName}</span>
                  </Td>
                  <Td>{u.email}</Td>
                  <Td>{USER_ROLE_LABEL[u.role]}</Td>
                  <Td>
                    {u.active ? (
                      <Badge tone="success">Ativo</Badge>
                    ) : (
                      <Badge tone="muted">Inativo</Badge>
                    )}
                  </Td>
                  <Td className="tabular-nums text-xs">
                    {formatDateTime(u.lastLoginAt) || 'Nunca'}
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Editar ${u.username}`}
                        onClick={() => setAction({ kind: 'edit', user: u })}
                      >
                        <Pencil aria-hidden="true" className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Alterar perfil de ${u.username}`}
                        disabled={self}
                        title={self ? 'Você não pode alterar o próprio perfil' : undefined}
                        onClick={() => setAction({ kind: 'role', user: u })}
                      >
                        <UserCog aria-hidden="true" className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Redefinir senha de ${u.username}`}
                        onClick={() => setAction({ kind: 'password', user: u })}
                      >
                        <KeyRound aria-hidden="true" className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={self && u.active}
                        onClick={() => setAction({ kind: 'toggle', user: u })}
                      >
                        {u.active ? 'Inativar' : 'Ativar'}
                      </Button>
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}

      {creating && <CreateDialog onClose={() => setCreating(false)} />}
      {action?.kind === 'edit' && <EditDialog user={action.user} onClose={close} />}
      {action?.kind === 'role' && <RoleDialog user={action.user} onClose={close} />}
      {action?.kind === 'password' && <PasswordDialog user={action.user} onClose={close} />}
      <ConfirmDialog
        open={action?.kind === 'toggle'}
        title={action?.user.active ? 'Inativar usuário' : 'Ativar usuário'}
        tone={action?.user.active ? 'danger' : 'primary'}
        message={
          action?.user.active
            ? `${action.user.username} perde o acesso ao sistema. O histórico é mantido.`
            : `${action?.user.username ?? ''} volta a acessar o sistema.`
        }
        confirmLabel={action?.user.active ? 'Inativar' : 'Ativar'}
        loading={toggle.isPending}
        error={toggle.isError ? errorMessage(toggle.error) : null}
        onConfirm={() => action && toggle.mutate(action.user)}
        onClose={close}
      />
    </>
  );
}
