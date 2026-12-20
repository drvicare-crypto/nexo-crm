export interface ToastData {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

/** Mensaje temporal de confirmación o error (esquina inferior derecha). */
export default function Toast({ toast }: { toast: ToastData | null }) {
  if (toast === null) return null;
  return (
    <div
      className={toast.kind === 'success' ? 'toast toast-success' : 'toast toast-error'}
      role="status"
      aria-live="polite"
    >
      <span aria-hidden="true">{toast.kind === 'success' ? '✓' : '⚠'}</span>
      <span>{toast.text}</span>
    </div>
  );
}
