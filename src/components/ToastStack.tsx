import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export type ToastTone = 'info' | 'warn' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const pausedRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!pausedRef.current) {
        onDismiss(toast.id);
      }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [toast.id, onDismiss]);

  const colors =
    toast.tone === 'error'
      ? {
          bg: 'var(--danger-surface)',
          border: 'var(--danger)',
          icon: 'var(--danger)',
        }
      : toast.tone === 'warn'
        ? {
            bg: 'var(--warn-surface)',
            border: 'var(--warn-border)',
            icon: 'var(--warn)',
          }
        : {
            bg: 'var(--surface)',
            border: 'var(--accent-border)',
            icon: 'var(--accent)',
          };

  return (
    <div
      className="pointer-events-auto flex items-start gap-2 rounded-[8px] border px-3 py-2.5 text-[12px] paper-sheet-shadow"
      style={{
        backgroundColor: colors.bg,
        borderColor: colors.border,
        color: 'var(--ink)',
      }}
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
      onFocusCapture={() => {
        pausedRef.current = true;
      }}
      onBlurCapture={() => {
        pausedRef.current = false;
      }}
    >
      {toast.tone === 'error' || toast.tone === 'warn' ? (
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: colors.icon }} strokeWidth={1.8} />
      ) : toast.tone === 'info' ? (
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: colors.icon }} strokeWidth={1.8} />
      ) : (
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: colors.icon }} strokeWidth={1.8} />
      )}
      <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] sf-transition"
        style={{ color: 'var(--ink-muted)' }}
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.6} />
      </button>
    </div>
  );
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  const latestMessage = toasts.length > 0 ? toasts[toasts.length - 1].message : '';

  useEffect(() => {
    if (!latestMessage) return;
    const doc = document as Document & { ariaNotify?: (msg: string) => void };
    if (typeof doc.ariaNotify === 'function') {
      doc.ariaNotify(latestMessage);
    }
  }, [latestMessage]);

  return (
    <div
      role="region"
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-4 right-4 z-40 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2"
    >
      {/* Polite live region fallback for browsers without document.ariaNotify */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {latestMessage}
      </div>
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
