import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bot, Plus, Search } from 'lucide-react';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Badge,
  Button,
  Card,
  CheckboxField,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
  SelectField,
  Tabs,
  TextAreaField,
  TextField,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { helpService } from '@/services/admin.service';
import type { HelpAudience, HelpContentResponse, HelpContentType } from '@/types/api';
import { HELP_AUDIENCE_LABEL, HELP_CONTENT_TYPE_LABEL } from '@/types/api';

type Tab = HelpContentType | 'GERENCIAR';

const TABS: { value: HelpContentType; label: string }[] = [
  { value: 'ONBOARDING', label: 'Primeiros passos' },
  { value: 'TUTORIAL', label: 'Tutoriais' },
  { value: 'DICA', label: 'Dicas' },
  { value: 'FAQ', label: 'Perguntas frequentes' },
];

const AUDIENCES = Object.keys(HELP_AUDIENCE_LABEL) as HelpAudience[];

// RF13 (RN51): responde dúvidas buscando na base de ajuda, sem dados pessoais.
function AssistantBox() {
  const [text, setText] = useState('');
  const [question, setQuestion] = useState('');
  const query = useQuery({
    queryKey: ['assistant', 'faq', question],
    queryFn: () => helpService.ask(question),
    enabled: question !== '',
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setQuestion(text.trim());
  };
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"
        >
          <Bot className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-bold text-ink">Pergunte ao assistente</h2>
          <p className="text-sm text-muted-fg">
            Ele procura a resposta nos tutoriais e nas perguntas frequentes.
          </p>
        </div>
      </div>
      <form onSubmit={submit} className="flex items-end gap-2">
        <div className="flex-1">
          <TextField
            label="Sua dúvida"
            placeholder="ex: como renovar um empréstimo?"
            value={text}
            onChange={(e) => setText(e.target.value)}
            icon={<Search className="size-4" />}
          />
        </div>
        <Button type="submit" disabled={!text.trim()} loading={query.isFetching}>
          Perguntar
        </Button>
      </form>
      {query.isError && <ErrorState error={query.error} />}
      {query.data && (
        <div aria-live="polite" className="flex flex-col gap-2">
          {query.data.message && <Alert tone="info">{query.data.message}</Alert>}
          {query.data.answers.map((a) => (
            <div key={a.id} className="rounded-xl bg-field px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                {HELP_CONTENT_TYPE_LABEL[a.type]}
              </p>
              <p className="font-semibold text-ink">{a.title}</p>
              <p className="mt-1 whitespace-pre-line text-sm text-ink">{a.content}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function ContentDialog({ content, onClose }: { content?: HelpContentResponse; onClose(): void }) {
  const [type, setType] = useState<HelpContentType>(content?.type ?? 'FAQ');
  const [title, setTitle] = useState(content?.title ?? '');
  const [body, setBody] = useState(content?.content ?? '');
  const [keywords, setKeywords] = useState(content?.keywords ?? '');
  const [audiences, setAudiences] = useState<HelpAudience[]>(
    content?.audiences ?? ['ADMIN', 'OPERADOR'],
  );
  const [order, setOrder] = useState(content ? String(content.displayOrder) : '');
  const [submitted, setSubmitted] = useState(false);
  const errors = {
    title: !title.trim() ? 'Informe o título.' : undefined,
    body: !body.trim() ? 'Escreva o conteúdo.' : undefined,
    audiences: audiences.length === 0 ? 'Escolha ao menos um público.' : undefined,
    order: order && !/^\d+$/.test(order) ? 'Use um número inteiro.' : undefined,
  };
  const mutation = useRefreshingMutation({
    mutationFn: () => {
      const req = {
        type,
        title: title.trim(),
        content: body.trim(),
        keywords: keywords.trim() || null,
        audiences,
        displayOrder: order ? Number(order) : null,
      };
      return content ? helpService.update(content.id, req) : helpService.create(req);
    },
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
      title={content ? 'Editar conteúdo' : 'Novo conteúdo de ajuda'}
      onClose={onClose}
      size="lg"
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
          <SelectField
            label="Tipo"
            value={type}
            onChange={(e) => setType(e.target.value as HelpContentType)}
            options={TABS.map((t) => ({ value: t.value, label: HELP_CONTENT_TYPE_LABEL[t.value] }))}
          />
          <TextField
            label="Título"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            error={submitted ? errors.title : undefined}
          />
          <TextField
            label="Ordem"
            inputMode="numeric"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
            error={submitted ? errors.order : undefined}
          />
        </div>
        <TextAreaField
          label="Conteúdo"
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          error={submitted ? errors.body : undefined}
        />
        <TextField
          label="Palavras-chave (ajudam o assistente)"
          value={keywords}
          maxLength={500}
          onChange={(e) => setKeywords(e.target.value)}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Público
          </legend>
          <div className="flex flex-wrap gap-4">
            {AUDIENCES.map((a) => (
              <CheckboxField
                key={a}
                label={HELP_AUDIENCE_LABEL[a]}
                checked={audiences.includes(a)}
                onChange={(e) =>
                  setAudiences((current) =>
                    e.target.checked ? [...current, a] : current.filter((x) => x !== a),
                  )
                }
              />
            ))}
          </div>
          {submitted && errors.audiences && (
            <p className="text-xs text-danger">{errors.audiences}</p>
          )}
          <p className="text-xs text-muted-fg">"Público" aparece também para quem não fez login.</p>
        </fieldset>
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

function ManagePanel() {
  const [editing, setEditing] = useState<HelpContentResponse | 'new' | null>(null);
  const query = useQuery({
    queryKey: ['help', 'all'],
    queryFn: () => helpService.list({ all: true }),
  });
  const toggle = useRefreshingMutation({
    mutationFn: (c: HelpContentResponse) => helpService.setActive(c.id, !c.active),
  });
  return (
    <div className="flex flex-col gap-3">
      <Button
        className="w-fit"
        onClick={() => setEditing('new')}
        iconLeft={<Plus className="size-4" />}
      >
        Novo conteúdo
      </Button>
      {toggle.isError && <Alert tone="danger">{errorMessage(toggle.error)}</Alert>}
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      <ul className="flex flex-col gap-2">
        {query.data?.map((c) => (
          <li
            key={c.id}
            className="flex flex-col gap-2 rounded-xl border border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="font-semibold text-ink">{c.title}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge tone="primary" dot={false}>
                  {HELP_CONTENT_TYPE_LABEL[c.type]}
                </Badge>
                {c.audiences.map((a) => (
                  <Badge key={a} tone="muted" dot={false}>
                    {HELP_AUDIENCE_LABEL[a]}
                  </Badge>
                ))}
                {!c.active && <Badge tone="warning">Inativo</Badge>}
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setEditing(c)}>
                Editar
              </Button>
              <Button size="sm" variant="ghost" onClick={() => toggle.mutate(c)}>
                {c.active ? 'Inativar' : 'Ativar'}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {editing && (
        <ContentDialog
          content={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

// RF14: tutoriais, dicas, perguntas frequentes e primeiros passos, conforme o perfil (RN53).
export function HelpPage() {
  const { isAdmin } = usePermissions();
  const [tab, setTab] = useState<Tab>('ONBOARDING');
  const query = useQuery({ queryKey: ['help', 'visible'], queryFn: () => helpService.list() });
  const items = (query.data ?? []).filter((c) => c.type === tab);

  return (
    <>
      <PageHeader
        title="Ajuda"
        description="Tutoriais, dicas e respostas para as dúvidas mais comuns."
      />
      <div className="flex flex-col gap-6">
        <AssistantBox />
        <div>
          <Tabs
            label="Tipos de conteúdo"
            value={tab}
            onChange={setTab}
            items={[
              ...TABS.map((t) => ({
                ...t,
                count: query.data?.filter((c) => c.type === t.value).length,
              })),
              ...(isAdmin ? [{ value: 'GERENCIAR' as const, label: 'Gerenciar conteúdos' }] : []),
            ]}
          />
          {tab === 'GERENCIAR' ? (
            <ManagePanel />
          ) : (
            <>
              {query.isPending && <LoadingState />}
              {query.isError && (
                <ErrorState error={query.error} onRetry={() => void query.refetch()} />
              )}
              {query.data && items.length === 0 && (
                <EmptyState title="Nenhum conteúdo nesta seção" />
              )}
              {tab === 'FAQ' ? (
                <div className="flex flex-col gap-2">
                  {items.map((c) => (
                    <details
                      key={c.id}
                      className="group rounded-xl border border-line bg-surface px-4 py-3"
                    >
                      <summary className="cursor-pointer font-semibold text-ink">{c.title}</summary>
                      <p className="mt-2 whitespace-pre-line text-sm text-ink">{c.content}</p>
                    </details>
                  ))}
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {items.map((c) => (
                    <Card key={c.id} className="flex flex-col gap-2">
                      <h2 className="font-bold text-ink">{c.title}</h2>
                      <p className="whitespace-pre-line text-sm text-ink">{c.content}</p>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
