import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useEffect } from 'react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastState {
  message: string;
  type?: ToastType;
}

export function ToastBanner({
  toast,
  onClose,
  duration = 4000,
}: {
  toast: ToastState | null;
  onClose: () => void;
  duration?: number;
}) {
  useEffect(() => {
    if (!toast || duration <= 0) return;
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [toast, duration, onClose]);

  if (!toast) return null;

  const type = toast.type || 'info';

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[9998] flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl border border-white/10 max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      {type === 'error' ? (
        <AlertCircle className="w-4 h-4 text-emergency shrink-0" />
      ) : type === 'success' ? (
        <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
      ) : (
        <Info className="w-4 h-4 text-[#2DD4BF] shrink-0" />
      )}
      <span className="text-xs font-semibold leading-snug">{toast.message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notification"
        className="text-white/50 hover:text-white transition-colors ml-1 shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
