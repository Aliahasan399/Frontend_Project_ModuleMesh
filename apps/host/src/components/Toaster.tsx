import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useToastStore } from '../stores/toast';
import styles from './Toaster.module.css';

const icons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
} as const;

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);
  return (
    <div className={styles.region} role="status" aria-live="polite" aria-label="Notifications">
      {toasts.map((toast) => {
        const Icon = icons[toast.tone];
        return (
          <div key={toast.id} className={[styles.toast, styles[toast.tone]].join(' ')}>
            <Icon size={16} className={styles.icon} aria-hidden="true" />
            <div className={styles.body}>
              <p className={styles.title}>{toast.title}</p>
              {toast.description ? <p className={styles.description}>{toast.description}</p> : null}
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={() => dismiss(toast.id)}
              aria-label={`Dismiss notification: ${toast.title}`}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
