/**
 * Admin confirmation / info dialog (blocking, modal). Renders when `dialog.show` is true.
 */
import { FocusTrap } from '@/src/components/atoms/Components';
import { cn } from '@/src/lib/utils';
import { AlertTriangle, ShieldCheck, Info } from 'lucide-react';

export interface AdminDialogState {
  show: boolean;
  title: string;
  message: string;
  onConfirm?: () => void;
  type: 'danger' | 'info' | 'success';
  showCancel?: boolean;
}

export function AdminDialog({ dialog, setDialog }: { dialog: AdminDialogState; setDialog: React.Dispatch<React.SetStateAction<AdminDialogState>> }) {
  if (!dialog.show) return null;
  return (
    <FocusTrap onClose={() => setDialog(prev => ({ ...prev, show: false }))}>
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-dialog-title"
      onClick={() => setDialog(prev => ({ ...prev, show: false }))}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200"
      >
        <div className="p-5 flex items-start gap-3.5">
          <div className={cn(
            "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
            dialog.type === 'danger' ? "bg-emergency/10 text-emergency" : dialog.type === 'success' ? "bg-success/10 text-success" : "bg-primary/10 text-primary"
          )}>
            {dialog.type === 'danger' ? <AlertTriangle className="w-5 h-5" /> : dialog.type === 'success' ? <ShieldCheck className="w-5 h-5" /> : <Info className="w-5 h-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="admin-dialog-title" className="text-sm font-black text-slate-900 tracking-tight capitalize">{dialog.title}</h3>
            <p className="text-slate-600 text-xs font-medium leading-relaxed mt-1">{dialog.message}</p>
          </div>
        </div>

        <div className="px-5 py-3.5 flex items-center justify-end gap-2 bg-slate-50/70 border-t border-slate-100">
          {dialog.showCancel && (
            <button
              type="button"
              onClick={() => setDialog(prev => ({ ...prev, show: false }))}
              className="px-4 h-9 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-100 transition-all"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (dialog.onConfirm) dialog.onConfirm();
              setDialog(prev => ({ ...prev, show: false }));
            }}
            className={cn(
              "px-4 h-9 rounded-xl font-bold text-xs text-white transition-all active:scale-95",
              dialog.type === 'danger' ? "bg-emergency hover:opacity-90" : dialog.type === 'success' ? "bg-success hover:opacity-90" : "bg-primary hover:opacity-90"
            )}
          >
            {dialog.showCancel ? 'Confirm' : 'Close'}
          </button>
        </div>
      </div>
    </div>
    </FocusTrap>
  );
}
