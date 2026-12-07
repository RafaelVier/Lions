import { useState, type FormEvent, type ReactNode } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/FormFields';
import { Modal } from '@/components/ui/Modal';

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
  error?: string | null;
  onConfirm(): void;
  onClose(): void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  tone = 'primary',
  loading,
  error,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Voltar
          </Button>
          <Button variant={tone} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm text-ink">
        <div>{message}</div>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Modal>
  );
}

export type ReasonDialogProps = {
  open: boolean;
  title: string;
  description?: ReactNode;
  label?: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  maxLength?: number;
  loading?: boolean;
  error?: string | null;
  onConfirm(reason: string): void;
  onClose(): void;
};

// Pede um texto obrigatório (motivo, justificativa, nota) antes de confirmar.
export function ReasonDialog({
  open,
  title,
  description,
  label = 'Motivo',
  confirmLabel,
  tone = 'primary',
  maxLength = 500,
  loading,
  error,
  onConfirm,
  onClose,
}: ReasonDialogProps) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const empty = reason.trim() === '';

  const close = () => {
    setReason('');
    setTouched(false);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!empty) onConfirm(reason.trim());
  };

  return (
    <Modal open={open} title={title} description={description} onClose={close} size="sm">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextAreaField
          label={label}
          value={reason}
          maxLength={maxLength}
          onChange={(e) => setReason(e.target.value)}
          error={touched && empty ? `${label} é obrigatório.` : undefined}
          data-autofocus
        />
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={loading}>
            Voltar
          </Button>
          <Button type="submit" variant={tone} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
