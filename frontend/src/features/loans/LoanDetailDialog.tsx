import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileDown, FileText, MessageCircle, PenLine, RefreshCw, Undo2, Upload } from 'lucide-react';
import { Link } from 'react-router';
import { errorMessage } from '@/api/errors';
import {
  Alert,
  Badge,
  Button,
  CheckboxField,
  DetailList,
  ErrorState,
  LoadingState,
  Modal,
  ReasonDialog,
  SelectField,
  StatusBadge,
  Tabs,
  TextAreaField,
  TextField,
} from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { useFileAction } from '@/hooks/useFileAction';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { openFile, saveFile } from '@/lib/files';
import { describeDue, formatDate, formatDateTime, todayIso } from '@/lib/format';
import { loanService } from '@/services/loan.service';
import type { LoanResponse, ReturnCondition } from '@/types/api';
import {
  EQUIPMENT_CONDITION_LABEL,
  RETURN_CONDITION_LABEL,
  SIGNATURE_TYPE_LABEL,
} from '@/types/api';

const SIGNED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_SIGNED_BYTES = 10 * 1024 * 1024;

function isOpen(loan: LoanResponse): boolean {
  return (
    loan.status === 'PENDENTE_ASSINATURA' || loan.status === 'ATIVO' || loan.status === 'ATRASADO'
  );
}

export function DueInfo({ loan }: { loan: LoanResponse }) {
  if (!isOpen(loan)) return null;
  if (loan.overdue) {
    return (
      <span className="text-xs font-semibold text-danger">
        {loan.daysOverdue} dia{loan.daysOverdue === 1 ? '' : 's'} de atraso
      </span>
    );
  }
  return (
    <span
      className={loan.dueSoon ? 'text-xs font-semibold text-warning-fg' : 'text-xs text-muted-fg'}
    >
      {describeDue(loan.expectedReturnDate)}
    </span>
  );
}

// RN21/RN06: assinatura digital (aceite) ou termo físico digitalizado.
function SignatureSection({ loan }: { loan: LoanResponse }) {
  const [mode, setMode] = useState<'digital' | 'fisica'>('digital');
  const [signer, setSigner] = useState(loan.signatoryName ?? '');
  const [accepted, setAccepted] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const digital = useRefreshingMutation({
    mutationFn: () => loanService.signDigital(loan.id, { signerName: signer.trim() || null }),
  });
  const physical = useRefreshingMutation({
    mutationFn: (selected: File) =>
      loanService.signPhysical(loan.id, selected, signer.trim() || null),
  });
  const mutation = mode === 'digital' ? digital : physical;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    if (mode === 'digital') {
      if (!accepted) {
        setLocalError('Confirme que o assinante leu e aceitou o termo.');
        return;
      }
      digital.mutate();
      return;
    }
    if (!file) {
      setLocalError('Escolha o arquivo do termo assinado (PDF, JPG ou PNG).');
      return;
    }
    if (!SIGNED_TYPES.includes(file.type)) {
      setLocalError('Formato não suportado. Envie PDF, JPG ou PNG.');
      return;
    }
    if (file.size > MAX_SIGNED_BYTES) {
      setLocalError('O arquivo deve ter no máximo 10 MB.');
      return;
    }
    physical.mutate(file);
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/5 p-4">
      <div>
        <h3 className="font-semibold text-ink">Assinatura do termo</h3>
        <p className="text-sm text-muted-fg">
          O empréstimo só fica ativo depois da assinatura. Abra o termo, colete a assinatura e
          registre aqui.
        </p>
      </div>
      {loan.requiresLegalGuardian && (
        <Alert tone="info">
          Beneficiário menor de idade ou legalmente incapaz: quem assina é o responsável legal
          {loan.signatoryName ? ` (${loan.signatoryName})` : ''}.
        </Alert>
      )}
      <Tabs
        label="Forma de assinatura"
        value={mode}
        onChange={(v) => {
          setMode(v);
          setLocalError(null);
        }}
        items={[
          { value: 'digital', label: 'Aceite digital' },
          { value: 'fisica', label: 'Termo assinado (arquivo)' },
        ]}
      />
      <form noValidate onSubmit={submit} className="flex flex-col gap-3">
        <TextField
          label="Nome de quem assina"
          value={signer}
          onChange={(e) => setSigner(e.target.value)}
          maxLength={150}
        />
        {mode === 'digital' ? (
          <CheckboxField
            label="Confirmo que o assinante leu o termo e concorda com as condições do empréstimo."
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`signed-file-${loan.id}`}
              className="text-[11px] font-semibold uppercase tracking-wide text-muted"
            >
              Termo assinado digitalizado
            </label>
            <input
              id={`signed-file-${loan.id}`}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              capture="environment"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-field file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary"
            />
            <p className="text-xs text-muted-fg">
              PDF, JPG ou PNG de até 10 MB (pode ser foto do celular).
            </p>
          </div>
        )}
        {(localError || mutation.isError) && (
          <Alert tone="danger">{localError ?? errorMessage(mutation.error)}</Alert>
        )}
        <Button
          type="submit"
          className="w-fit"
          loading={mutation.isPending}
          iconLeft={
            mode === 'digital' ? <PenLine className="size-4" /> : <Upload className="size-4" />
          }
        >
          {mode === 'digital' ? 'Registrar aceite digital' : 'Enviar termo assinado'}
        </Button>
      </form>
    </section>
  );
}

// RN24/RN40: vistoria na devolução; avaria abre manutenção e ocorrência.
function ReturnSection({ loan, onDone }: { loan: LoanResponse; onDone(): void }) {
  const today = todayIso();
  const [condition, setCondition] = useState<ReturnCondition>('BOM_ESTADO');
  const [damage, setDamage] = useState('');
  const [date, setDate] = useState(today);
  const [localError, setLocalError] = useState<string | null>(null);
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      loanService.registerReturn(loan.id, {
        returnCondition: condition,
        damageDescription: damage.trim() || null,
        returnPhotoUrl: null,
        returnDate: date === today ? null : date,
      }),
    onSuccess: onDone,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    if (condition === 'DANIFICADO' && !damage.trim()) {
      setLocalError('Descreva a avaria do equipamento danificado.');
      return;
    }
    if (date > today || date < loan.loanDate) {
      setLocalError('A data da devolução deve estar entre a retirada e hoje.');
      return;
    }
    mutation.mutate();
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-xl border border-line p-4"
    >
      <h3 className="font-semibold text-ink">Registrar devolução</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Condição do equipamento"
          value={condition}
          onChange={(e) => setCondition(e.target.value as ReturnCondition)}
          options={(Object.keys(RETURN_CONDITION_LABEL) as ReturnCondition[]).map((c) => ({
            value: c,
            label: RETURN_CONDITION_LABEL[c],
          }))}
        />
        <TextField
          label="Data da devolução"
          type="date"
          min={loan.loanDate}
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value || today)}
        />
      </div>
      {condition !== 'BOM_ESTADO' && (
        <>
          <TextAreaField
            label={
              condition === 'DANIFICADO'
                ? 'Descrição da avaria (obrigatória)'
                : 'Descrição da avaria'
            }
            value={damage}
            maxLength={1000}
            onChange={(e) => setDamage(e.target.value)}
          />
          <Alert tone="warning">
            O item vai para manutenção corretiva e será registrada uma ocorrência de dano para o
            beneficiário, que fica bloqueado para novos empréstimos até a resolução.
          </Alert>
        </>
      )}
      {(localError || mutation.isError) && (
        <Alert tone="danger">{localError ?? errorMessage(mutation.error)}</Alert>
      )}
      <Button
        type="submit"
        className="w-fit"
        loading={mutation.isPending}
        iconLeft={<Undo2 className="size-4" />}
      >
        Confirmar devolução
      </Button>
    </form>
  );
}

function AdjustmentDialog({ loanId, onClose }: { loanId: number; onClose(): void }) {
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const mutation = useRefreshingMutation({
    mutationFn: () =>
      loanService.addAdjustment(loanId, { description: description.trim(), reason: reason.trim() }),
    onSuccess: onClose,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (description.trim() && reason.trim()) mutation.mutate();
  };
  return (
    <Modal
      open
      title="Lançar ajuste"
      description="Correção em registro concluído (RN41)."
      onClose={onClose}
      size="sm"
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-3">
        <TextAreaField
          label="Descrição do ajuste"
          value={description}
          maxLength={1000}
          onChange={(e) => setDescription(e.target.value)}
          error={submitted && !description.trim() ? 'Informe a descrição.' : undefined}
          data-autofocus
        />
        <TextAreaField
          label="Motivo"
          rows={2}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
          error={submitted && !reason.trim() ? 'Informe o motivo.' : undefined}
        />
        {mutation.isError && <Alert tone="danger">{errorMessage(mutation.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Voltar
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Lançar ajuste
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function LoanDetail({ loan }: { loan: LoanResponse }) {
  const { isAdmin, isStaff } = usePermissions();
  const files = useFileAction();
  const [showReturn, setShowReturn] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const renew = useRefreshingMutation({ mutationFn: () => loanService.renew(loan.id) });
  const cancel = useRefreshingMutation({
    mutationFn: (reason: string) => loanService.cancel(loan.id, reason),
    onSuccess: () => setCancelOpen(false),
  });
  const open = isOpen(loan);
  const active = loan.status === 'ATIVO' || loan.status === 'ATRASADO';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge kind="loan" status={loan.status} />
        <DueInfo loan={loan} />
        {loan.retroactive && <Badge tone="muted">Retroativo</Badge>}
      </div>

      <DetailList
        items={[
          {
            label: 'Beneficiário',
            value: loan.beneficiaryId ? (
              <Link
                className="font-semibold text-primary hover:underline"
                to={`/beneficiarios/${loan.beneficiaryId}`}
              >
                {loan.beneficiaryName}
              </Link>
            ) : (
              loan.beneficiaryName
            ),
          },
          {
            label: 'Equipamento',
            value: loan.patrimonyNumber ? (
              <Link
                className="font-semibold text-primary hover:underline"
                to={`/estoque/${encodeURIComponent(loan.patrimonyNumber)}`}
              >
                {loan.patrimonyNumber} · {loan.equipmentTypeDescription}
              </Link>
            ) : null,
          },
          { label: 'Retirada', value: formatDate(loan.loanDate) },
          { label: 'Devolução prevista', value: formatDate(loan.expectedReturnDate) },
          { label: 'Renovações', value: String(loan.renewalCount) },
          {
            label: 'Condição na entrega',
            value: loan.initialCondition ? EQUIPMENT_CONDITION_LABEL[loan.initialCondition] : null,
          },
          {
            label: 'Assinatura',
            value: loan.signatureType
              ? `${SIGNATURE_TYPE_LABEL[loan.signatureType]} — ${loan.signedByName ?? ''}, ${formatDateTime(loan.signedAt)}`
              : 'Pendente',
          },
          { label: 'Registrado por', value: loan.createdBy },
          { label: 'Observações da entrega', value: loan.deliveryNotes, wide: true },
          ...(loan.retroactive
            ? [
                {
                  label: 'Justificativa do retroativo',
                  value: loan.retroactiveJustification,
                  wide: true,
                },
              ]
            : []),
          ...(loan.status === 'CANCELADO'
            ? [
                {
                  label: 'Cancelamento',
                  value: `${loan.cancelReason ?? ''} (${loan.canceledBy ?? ''}, ${formatDateTime(loan.canceledAt)})`,
                  wide: true,
                },
              ]
            : []),
          {
            label: 'Hash SHA-256 do termo',
            value: loan.termHashSha256 ? (
              <code className="break-all text-xs text-muted-fg">{loan.termHashSha256}</code>
            ) : null,
            wide: true,
          },
        ]}
      />

      {isStaff && (
        <div className="flex flex-wrap gap-2">
          {loan.termAvailable && (
            <Button
              variant="secondary"
              loading={files.pending}
              onClick={() => void files.run(() => loanService.term(loan.id), openFile)}
              iconLeft={<FileText className="size-4" />}
            >
              Termo em PDF
            </Button>
          )}
          {loan.signedDocumentAvailable && (
            <Button
              variant="secondary"
              onClick={() => void files.run(() => loanService.signedTerm(loan.id), saveFile)}
              iconLeft={<FileDown className="size-4" />}
            >
              Termo assinado
            </Button>
          )}
          {loan.whatsappLink && (
            <a
              href={loan.whatsappLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <MessageCircle aria-hidden="true" className="size-4 text-success" />
              Lembrar pelo WhatsApp
            </a>
          )}
        </div>
      )}
      {files.error && <Alert tone="danger">{files.error}</Alert>}

      {isStaff && loan.status === 'PENDENTE_ASSINATURA' && <SignatureSection loan={loan} />}

      {isStaff && active && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => renew.mutate()}
              disabled={loan.canRenew === false}
              loading={renew.isPending}
              iconLeft={<RefreshCw className="size-4" />}
            >
              Renovar
            </Button>
            <Button
              variant="secondary"
              onClick={() => setShowReturn((v) => !v)}
              iconLeft={<Undo2 className="size-4" />}
              aria-expanded={showReturn}
            >
              Registrar devolução
            </Button>
          </div>
          {loan.canRenew === false && loan.renewalBlockers && loan.renewalBlockers.length > 0 && (
            <Alert tone="info" title="Renovação indisponível">
              <ul className="list-disc pl-4">
                {loan.renewalBlockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </Alert>
          )}
          {renew.isError && <Alert tone="danger">{errorMessage(renew.error)}</Alert>}
          {renew.isSuccess && (
            <Alert tone="success">
              Empréstimo renovado até {formatDate(renew.data.expectedReturnDate)}.
            </Alert>
          )}
          {showReturn && <ReturnSection loan={loan} onDone={() => setShowReturn(false)} />}
        </section>
      )}

      {loan.returnInfo && (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold text-ink">Devolução</h3>
          <DetailList
            items={[
              { label: 'Data', value: formatDate(loan.returnInfo.returnDate) },
              { label: 'Condição', value: loan.returnInfo.returnConditionDescription },
              { label: 'Recebido por', value: loan.returnInfo.receivedBy },
              { label: 'Avaria', value: loan.returnInfo.damageDescription, wide: true },
            ]}
          />
        </section>
      )}

      {loan.renewals && loan.renewals.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold text-ink">Renovações</h3>
          <ul className="flex flex-col gap-1 text-sm text-ink">
            {loan.renewals.map((r) => (
              <li key={r.id}>
                {formatDate(r.previousDueDate)} → {formatDate(r.newDueDate)}
                <span className="text-muted-fg">
                  {' '}
                  · {r.renewedBy ?? ''} em {formatDateTime(r.renewedAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {loan.adjustments && loan.adjustments.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold text-ink">Ajustes</h3>
          <ul className="flex flex-col gap-2 text-sm">
            {loan.adjustments.map((a) => (
              <li key={a.id} className="rounded-lg bg-field px-3 py-2">
                <p className="text-ink">{a.description}</p>
                <p className="text-xs text-muted-fg">
                  Motivo: {a.reason} · {a.registeredBy} em {formatDateTime(a.registeredAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isAdmin && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          {open && (
            <Button variant="danger" size="sm" onClick={() => setCancelOpen(true)}>
              Cancelar empréstimo
            </Button>
          )}
          {!open && (
            <Button variant="secondary" size="sm" onClick={() => setAdjustOpen(true)}>
              Lançar ajuste
            </Button>
          )}
        </div>
      )}

      <ReasonDialog
        open={cancelOpen}
        title="Cancelar empréstimo"
        description="O equipamento volta a ficar disponível (e vai para o primeiro da fila). Informe o motivo (RN26)."
        confirmLabel="Cancelar empréstimo"
        tone="danger"
        loading={cancel.isPending}
        error={cancel.isError ? errorMessage(cancel.error) : null}
        onConfirm={(reason) => cancel.mutate(reason)}
        onClose={() => setCancelOpen(false)}
      />
      {adjustOpen && <AdjustmentDialog loanId={loan.id} onClose={() => setAdjustOpen(false)} />}
    </div>
  );
}

export function LoanDetailDialog({ loanId, onClose }: { loanId: number; onClose(): void }) {
  const query = useQuery({
    queryKey: ['loans', 'detail', loanId],
    queryFn: () => loanService.get(loanId),
  });
  return (
    <Modal open title={`Empréstimo nº ${loanId}`} onClose={onClose} size="lg">
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && <LoanDetail loan={query.data} />}
    </Modal>
  );
}
