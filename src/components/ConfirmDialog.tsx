import { AlertTriangle } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warn';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    const value = dialog?.returnValue ?? '';
    if (dialog) dialog.returnValue = '';
    if (value === 'confirm') {
      onConfirm();
    } else {
      onCancel();
    }
  };

  const accentColor = tone === 'danger' ? 'var(--danger)' : 'var(--warn)';
  const surfaceColor = tone === 'danger' ? 'var(--danger-surface)' : 'var(--warn-surface)';
  const borderColor = tone === 'danger' ? 'var(--danger)' : 'var(--warn-border)';

  return (
    <dialog
      ref={dialogRef}
      className="sf-dialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={handleClose}
    >
      <div
        className="overflow-hidden rounded-[8px] border paper-sheet-shadow"
        style={{ backgroundColor: 'var(--surface)', borderColor }}
      >
        <div
          className="flex items-start gap-2.5 border-b px-4 py-3"
          style={{ backgroundColor: surfaceColor, borderColor }}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accentColor }} strokeWidth={1.8} />
          <h1 id={titleId} className="text-[13px] font-semibold" style={{ color: accentColor }}>
            {title}
          </h1>
        </div>

        <p id={descId} className="px-4 py-3 text-[12px]" style={{ color: 'var(--ink)' }}>
          {description}
        </p>

        <form
          method="dialog"
          className="flex items-center justify-end gap-2 border-t px-4 py-2.5"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
        >
          <button
            type="submit"
            value="cancel"
            autoFocus
            className="h-8 rounded-[6px] border px-3 text-[12px] font-medium"
            style={{
              borderColor: 'var(--border)',
              backgroundColor: 'var(--surface)',
              color: 'var(--ink)',
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            value="confirm"
            className="h-8 rounded-[6px] px-3 text-[12px] font-semibold text-white"
            style={{ backgroundColor: accentColor }}
          >
            {confirmLabel}
          </button>
        </form>
      </div>
    </dialog>
  );
}
