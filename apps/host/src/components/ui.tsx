import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { X } from 'lucide-react';
import styles from './ui.module.css';

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, children, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={[styles.button, styles[`button-${variant}`], styles[`button-${size}`], className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {icon ? (
        <span className={styles['button-icon']} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children ? <span>{children}</span> : null}
    </button>
  );
});

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, required, children }: FieldProps) {
  return (
    <div className={styles.field}>
      <label className={styles['field-label']} htmlFor={htmlFor}>
        {label}
        {required ? <span className={styles.required}> *</span> : null}
      </label>
      {children}
      {error ? (
        <p className={styles['field-error']} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className={styles['field-hint']}>{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return (
      <input ref={ref} className={[styles.input, className].filter(Boolean).join(' ')} {...rest} />
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) {
    return (
      <select ref={ref} className={[styles.select, className].filter(Boolean).join(' ')} {...rest}>
        {children}
      </select>
    );
  },
);

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, rows = 3, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={[styles.textarea, className].filter(Boolean).join(' ')}
      {...rest}
    />
  );
});

// ---------------------------------------------------------------------------
// Card, Badge, PageHeader
// ---------------------------------------------------------------------------

export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
  padded = true,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')}>
      {title || actions ? (
        <header className={styles['card-header']}>
          <div>
            {title ? <h2 className={styles['card-title']}>{title}</h2> : null}
            {subtitle ? <p className={styles['card-subtitle']}>{subtitle}</p> : null}
          </div>
          {actions ? <div className={styles['card-actions']}>{actions}</div> : null}
        </header>
      ) : null}
      <div className={padded ? styles['card-body'] : undefined}>{children}</div>
    </section>
  );
}

type BadgeTone = 'neutral' | 'accent' | 'info' | 'warn' | 'danger' | 'violet';

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
}) {
  return (
    <span className={[styles.badge, styles[`badge-${tone}`]].join(' ')}>
      {dot ? <span className={styles['badge-dot']} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <header className={styles['page-header']}>
      <div>
        {eyebrow ? <p className={styles['page-eyebrow']}>{eyebrow}</p> : null}
        <h1 className={styles['page-title']}>{title}</h1>
        {description ? <p className={styles['page-description']}>{description}</p> : null}
      </div>
      {actions ? <div className={styles['page-actions']}>{actions}</div> : null}
    </header>
  );
}

// ---------------------------------------------------------------------------
// Empty state & inline alerts
// ---------------------------------------------------------------------------

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      {icon ? (
        <div className={styles['empty-icon']} aria-hidden="true">
          {icon}
        </div>
      ) : null}
      <h3 className={styles['empty-title']}>{title}</h3>
      {description ? <p className={styles['empty-description']}>{description}</p> : null}
      {action ? <div className={styles['empty-action']}>{action}</div> : null}
    </div>
  );
}

type AlertTone = 'info' | 'warn' | 'danger' | 'accent';

export function Alert({
  tone = 'info',
  title,
  children,
  icon,
}: {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div
      className={[styles.alert, styles[`alert-${tone}`]].join(' ')}
      role={tone === 'danger' ? 'alert' : 'note'}
    >
      {icon ? (
        <span className={styles['alert-icon']} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <div className={styles['alert-content']}>
        {title ? <p className={styles['alert-title']}>{title}</p> : null}
        {children ? <div className={styles['alert-body']}>{children}</div> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Modal (native <dialog>, focus managed by the browser)
// ---------------------------------------------------------------------------

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleCancel = (event: Event): void => {
      event.preventDefault();
      onClose();
    };
    dialog.addEventListener('cancel', handleCancel);
    return () => dialog.removeEventListener('cancel', handleCancel);
  }, [onClose]);

  // A native dialog handles its own backdrop: clicks on the dialog element itself are
  // outside the content, so they close it. Listen there instead of using JSX handlers,
  // which avoids putting mouse listeners on a non-interactive element.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClick = (event: MouseEvent): void => {
      if (event.target === dialog) onClose();
    };
    dialog.addEventListener('click', handleClick);
    return () => dialog.removeEventListener('click', handleClick);
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      className={[styles.dialog, styles[`dialog-${size}`]].join(' ')}
      aria-labelledby={titleId}
    >
      {open ? (
        <div className={styles['dialog-inner']}>
          <header className={styles['dialog-header']}>
            <h2 id={titleId} className={styles['dialog-title']}>
              {title}
            </h2>
            <button
              type="button"
              className={styles['icon-button']}
              onClick={onClose}
              aria-label="Close dialog"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className={styles['dialog-body']}>{children}</div>
          {footer ? <footer className={styles['dialog-footer']}>{footer}</footer> : null}
        </div>
      ) : null}
    </dialog>
  );
}

// ---------------------------------------------------------------------------
// Confirm dialog
// ---------------------------------------------------------------------------

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant={tone} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className={styles['confirm-message']}>{message}</div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Tabs (simple roving tablist)
// ---------------------------------------------------------------------------

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: Array<TabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className={styles.tabs} role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.id === value}
          className={[styles.tab, item.id === value ? styles['tab-active'] : '']
            .filter(Boolean)
            .join(' ')}
          onClick={() => onChange(item.id)}
        >
          {item.label}
          {typeof item.count === 'number' ? (
            <span className={styles['tab-count']}>{item.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Code block and key/value summary
// ---------------------------------------------------------------------------

export function Code({ children, block = false }: { children: ReactNode; block?: boolean }) {
  if (block) return <pre className={styles['code-block']}>{children}</pre>;
  return <code className={styles['code-inline']}>{children}</code>;
}

export function KeyValue({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className={styles['kv']}>
      {items.map((item) => (
        <div key={item.label} className={styles['kv-row']}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Small segmented control used for filters and mode switches. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className={styles.segmented} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          className={[styles['segment'], option.value === value ? styles['segment-active'] : '']
            .filter(Boolean)
            .join(' ')}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Inline spinner for buttons and loading bars. */
export function Spinner({ size = 16, label }: { size?: number; label?: string }) {
  return (
    <span
      className={styles['spinner']}
      style={{ width: size, height: size }}
      role={label ? 'status' : undefined}
    >
      {label ? <span className="mm-visually-hidden">{label}</span> : null}
    </span>
  );
}
