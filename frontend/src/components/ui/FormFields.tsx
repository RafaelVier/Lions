import { useId } from 'react';
import type {
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

const LABEL = 'text-[11px] font-semibold uppercase tracking-wide text-muted';
const CONTROL =
  'w-full rounded-lg border bg-field text-sm text-ink placeholder:text-muted-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60';

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="text-xs text-danger">
      {error}
    </p>
  );
}

function FieldHint({ id, hint }: { id: string; hint?: ReactNode }) {
  if (!hint) return null;
  return (
    <p id={id} className="text-xs text-muted-fg">
      {hint}
    </p>
  );
}

function describedBy(error: string | undefined, hint: ReactNode, errorId: string, hintId: string) {
  const ids = [error ? errorId : null, hint ? hintId : null].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

export type SelectOption = { value: string; label: string };

export type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  hint?: ReactNode;
  ref?: Ref<HTMLSelectElement>;
};

export function SelectField({
  label,
  options,
  placeholder,
  error,
  hint,
  id,
  className,
  ref,
  ...rest
}: SelectFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className={LABEL}>
        {label}
      </label>
      <select
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error, hint, `${fieldId}-error`, `${fieldId}-hint`)}
        className={cn(
          CONTROL,
          'h-11 px-3',
          error ? 'border-danger' : 'border-transparent',
          className,
        )}
        {...rest}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldHint id={`${fieldId}-hint`} hint={hint} />
      <FieldError id={`${fieldId}-error`} error={error} />
    </div>
  );
}

export type TextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  error?: string;
  hint?: ReactNode;
  ref?: Ref<HTMLTextAreaElement>;
};

export function TextAreaField({
  label,
  error,
  hint,
  id,
  className,
  ref,
  rows = 3,
  ...rest
}: TextAreaFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className={LABEL}>
        {label}
      </label>
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error, hint, `${fieldId}-error`, `${fieldId}-hint`)}
        className={cn(
          CONTROL,
          'px-3 py-2.5',
          error ? 'border-danger' : 'border-transparent',
          className,
        )}
        {...rest}
      />
      <FieldHint id={`${fieldId}-hint`} hint={hint} />
      <FieldError id={`${fieldId}-error`} error={error} />
    </div>
  );
}

export type CheckboxFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode;
  description?: ReactNode;
  error?: string;
  ref?: Ref<HTMLInputElement>;
};

export function CheckboxField({
  label,
  description,
  error,
  id,
  ref,
  className,
  ...rest
}: CheckboxFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex items-start gap-2.5">
        <input
          ref={ref}
          id={fieldId}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          className="mt-0.5 size-4 shrink-0 accent-primary"
          {...rest}
        />
        <label htmlFor={fieldId} className="text-sm text-ink">
          {label}
          {description && <span className="block text-xs text-muted-fg">{description}</span>}
        </label>
      </div>
      <FieldError id={`${fieldId}-error`} error={error} />
    </div>
  );
}
