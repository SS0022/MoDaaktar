import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Bell, Info, X, Zap } from 'lucide-react';
import { cn, formatDate } from '@/src/lib/utils';

export interface NotificationItem {
  id: number | string;
  title?: string;
  message?: string;
  type?: string;
  created_at?: string;
}

export interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  title?: string;
  subtitle?: string;
  emptyTitle?: string;
  emptySubtitle?: string;
  closeLabel?: string;
  footerAction?: {
    label: string;
    onClick: () => void;
  };
}

function stripHtml(raw?: string): string {
  if (!raw) return '';
  return String(raw).replace(/<[^>]*>/g, '').trim();
}

export function NotificationsDrawer({
  open,
  onClose,
  notifications,
  title = 'Notifications',
  subtitle = 'Recent updates and alerts',
  emptyTitle = 'No notifications yet',
  emptySubtitle = 'You are all caught up. New updates will appear here.',
  closeLabel = 'Close notifications',
  footerAction,
}: NotificationsDrawerProps) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div data-notifications-drawer="true">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => onCloseRef.current()}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-[100]"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed top-0 right-0 h-full w-[88%] max-w-sm bg-white z-[110] shadow-2xl flex flex-col border-l border-slate-200/80"
          >
            {/* Header */}
            <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-200/80 flex items-center justify-between gap-3 bg-slate-50/70">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 id={titleId} className="text-base font-bold text-slate-900 leading-tight truncate">
                    {title}
                  </h2>
                  <p className="text-[11px] font-medium text-slate-600 mt-0.5 truncate">{subtitle}</p>
                </div>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                aria-label={closeLabel}
                onClick={onClose}
                className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-3.5 py-3.5 sm:px-4 sm:py-4 bg-slate-50/40">
              {notifications.length > 0 ? (
                <ul role="list" className="space-y-2.5">
                  {notifications.map((n) => {
                    const isAlert = n.type === 'alert';
                    const isPromo = n.type === 'promotion';
                    const cleanMessage = stripHtml(n.message);

                    return (
                      <motion.li
                        key={n.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-xs relative overflow-hidden"
                      >
                        <div
                          aria-hidden="true"
                          className={cn(
                            'absolute top-0 left-0 w-1 h-full',
                            isAlert ? 'bg-emergency' : isPromo ? 'bg-amber-500' : 'bg-primary'
                          )}
                        />
                        <div className="flex items-start gap-3 pl-1.5">
                          <div
                            aria-hidden="true"
                            className={cn(
                              'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border mt-0.5',
                              isAlert
                                ? 'bg-red-50 border-red-200/70 text-emergency'
                                : isPromo
                                  ? 'bg-amber-50 border-amber-200/70 text-amber-600'
                                  : 'bg-primary/5 border-primary/15 text-primary'
                            )}
                          >
                            {isAlert ? (
                              <AlertTriangle className="w-4 h-4" />
                            ) : isPromo ? (
                              <Zap className="w-4 h-4" />
                            ) : (
                              <Info className="w-4 h-4" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-0.5">
                              <h3 className="text-[13px] font-semibold text-slate-900 leading-snug">
                                {n.title || 'Notification'}
                              </h3>
                              {n.created_at && (
                                <time
                                  dateTime={n.created_at}
                                  className="text-[11px] font-medium text-slate-500 shrink-0"
                                >
                                  {formatDate(n.created_at)}
                                </time>
                              )}
                            </div>
                            {cleanMessage && (
                              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line break-words">
                                {cleanMessage}
                              </p>
                            )}
                          </div>
                        </div>
                      </motion.li>
                    );
                  })}
                </ul>
              ) : (
                <div
                  role="status"
                  className="flex flex-col items-center justify-center py-16 px-4 text-center"
                >
                  <div
                    aria-hidden="true"
                    className="w-12 h-12 bg-slate-100 border border-slate-200/70 rounded-xl flex items-center justify-center mb-2.5"
                  >
                    <Bell className="w-6 h-6 text-slate-400" />
                  </div>
                  <p className="text-xs font-semibold text-slate-700">{emptyTitle}</p>
                  <p className="text-[11px] text-slate-500 mt-1 max-w-xs leading-relaxed">{emptySubtitle}</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-200/80 bg-white flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-slate-600" aria-live="polite">
                {notifications.length === 1
                  ? '1 notification'
                  : `${notifications.length} notifications`}
              </span>
              {footerAction && (
                <button
                  type="button"
                  onClick={footerAction.onClick}
                  className="px-3.5 py-2 bg-primary text-white text-xs font-semibold rounded-lg hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-all active:scale-95"
                >
                  {footerAction.label}
                </button>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
