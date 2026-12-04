import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/src/lib/utils';

interface TooltipProps {
  content?: string;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

type Side = 'top' | 'bottom' | 'left' | 'right';

export function Tooltip({ content, children, side = 'top', className }: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    actualSide: Side;
    arrowPos: number;
    ready: boolean;
  }>({ top: -9999, left: -9999, actualSide: side, arrowPos: 0, ready: false });

  const updatePosition = () => {
    const trigger = triggerRef.current;
    const tip = tipRef.current;
    if (!trigger || !tip) return;

    const rect = trigger.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const gap = 8;
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let actualSide: Side = side;
    if (side === 'top' && rect.top - tipRect.height - gap < pad && vh - rect.bottom > rect.top) {
      actualSide = 'bottom';
    } else if (side === 'bottom' && rect.bottom + tipRect.height + gap > vh - pad && rect.top > vh - rect.bottom) {
      actualSide = 'top';
    } else if (side === 'left' && rect.left - tipRect.width - gap < pad && vw - rect.right > rect.left) {
      actualSide = 'right';
    } else if (side === 'right' && rect.right + tipRect.width + gap > vw - pad && rect.left > vw - rect.right) {
      actualSide = 'left';
    }

    let top = 0;
    let left = 0;
    let arrowPos = 0;

    if (actualSide === 'top' || actualSide === 'bottom') {
      top = actualSide === 'top' ? rect.top - tipRect.height - gap : rect.bottom + gap;
      top = Math.max(pad, Math.min(top, vh - tipRect.height - pad));

      const rawLeft = rect.left + rect.width / 2 - tipRect.width / 2;
      left = Math.max(pad, Math.min(rawLeft, vw - tipRect.width - pad));

      const triggerCenterX = rect.left + rect.width / 2;
      arrowPos = Math.max(10, Math.min(triggerCenterX - left, tipRect.width - 10));
    } else {
      left = actualSide === 'left' ? rect.left - tipRect.width - gap : rect.right + gap;
      left = Math.max(pad, Math.min(left, vw - tipRect.width - pad));

      const rawTop = rect.top + rect.height / 2 - tipRect.height / 2;
      top = Math.max(pad, Math.min(rawTop, vh - tipRect.height - pad));

      const triggerCenterY = rect.top + rect.height / 2;
      arrowPos = Math.max(10, Math.min(triggerCenterY - top, tipRect.height - 10));
    }

    setCoords({ top, left, actualSide, arrowPos, ready: true });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, content, side]);

  useEffect(() => {
    if (!open) return;
    const handleClose = () => setOpen(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('resize', handleClose);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('resize', handleClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!content) return <>{children}</>;

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={() => {
          setCoords(prev => ({ ...prev, ready: false }));
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => {
          setCoords(prev => ({ ...prev, ready: false }));
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        className={cn('inline-flex items-center', className)}
      >
        {children}
      </span>

      {open && typeof document !== 'undefined' && createPortal(
        <span
          ref={tipRef}
          role="tooltip"
          style={{ top: coords.top, left: coords.left }}
          className={cn(
            'pointer-events-none fixed z-[9999] max-w-[calc(100vw-16px)] px-2.5 py-1 rounded-lg',
            'bg-slate-900 text-white text-[11px] font-semibold leading-snug shadow-lg border border-slate-800',
            'transition-opacity duration-150',
            coords.ready ? 'opacity-100' : 'opacity-0'
          )}
        >
          {content}
          <span
            style={
              coords.actualSide === 'top' || coords.actualSide === 'bottom'
                ? { left: coords.arrowPos, transform: 'translateX(-50%) rotate(45deg)' }
                : { top: coords.arrowPos, transform: 'translateY(-50%) rotate(45deg)' }
            }
            className={cn(
              'absolute w-2 h-2 bg-slate-900 border-slate-800',
              coords.actualSide === 'top' && '-bottom-1 border-r border-b',
              coords.actualSide === 'bottom' && '-top-1 border-l border-t',
              coords.actualSide === 'left' && '-right-1 border-r border-t',
              coords.actualSide === 'right' && '-left-1 border-l border-b'
            )}
          />
        </span>,
        document.body
      )}
    </>
  );
}
