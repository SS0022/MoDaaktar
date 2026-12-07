/**
 * Non-blocking feedback / undo toast (bottom-right, z-9998). Renders when `toast` is set.
 */
import { AlertCircle, Info, CheckCircle2, X } from 'lucide-react';

export interface AdminToastState {
  message: string;
  undo?: () => void;
  type?: 'success' | 'info' | 'danger';
}

export function AdminToast({ toast, setToast }: { toast: AdminToastState | null; setToast: React.Dispatch<React.SetStateAction<AdminToastState | null>> }) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-4 right-4 z-[9998] sm:left-auto sm:right-5 sm:bottom-5 flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl border border-white/10 animate-in fade-in slide-in-from-bottom-4 duration-200 sm:max-w-sm"
    >
      {toast.type === 'danger' ? (
        <AlertCircle className="w-4 h-4 text-emergency shrink-0" />
      ) : toast.type === 'info' ? (
        <Info className="w-4 h-4 text-[#2DD4BF] shrink-0" />
      ) : (
        <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
      )}
      <span className="text-xs font-semibold leading-snug">{toast.message}</span>
      {toast.undo && (
        <button
          type="button"
          onClick={async () => {
            const fn = toast.undo;
            setToast(null);
            if (fn) await fn();
          }}
          className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-black text-white transition-colors"
        >
          Undo
        </button>
      )}
      <button
        type="button"
        onClick={() => setToast(null)}
        aria-label="Dismiss notification"
        className="text-white/50 hover:text-white transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
