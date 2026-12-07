import { RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { cn } from '@/src/lib/utils';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseDateStr(val?: string): { year: number; month: number; day: number } | null {
  if (!val) return null;
  const clean = val.split('T')[0];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
}

function formatDateDisplay(val?: string): string {
  const p = parseDateStr(val);
  if (!p) return '';
  return `${String(p.day).padStart(2, '0')} ${SHORT_MONTHS[p.month]} ${p.year}`;
}

function parseTimeStr(val?: string): { hour24: number; minute: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec((val || '').trim());
  if (!m) return { hour24: 9, minute: 0 };
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return { hour24: h, minute: min };
}

function formatTimeDisplay(val?: string): string {
  if (!val) return '';
  const { hour24, minute } = parseTimeStr(val);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

function usePopoverPosition(open: boolean, triggerRef: RefObject<HTMLElement | null>, popRef: RefObject<HTMLDivElement | null>, onClose: () => void) {
  const [coords, setCoords] = useState({ top: -9999, left: -9999, ready: false });

  useLayoutEffect(() => {
    if (!open) {
      setCoords(prev => ({ ...prev, ready: false }));
      return;
    }
    const trigger = triggerRef.current;
    const pop = popRef.current;
    if (!trigger || !pop) return;

    const rect = trigger.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const gap = 6;
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = rect.bottom + gap;
    if (top + popRect.height > vh - pad && rect.top - popRect.height - gap >= pad) {
      top = rect.top - popRect.height - gap;
    }
    top = Math.max(pad, Math.min(top, vh - popRect.height - pad));

    let left = rect.left;
    if (left + popRect.width > vw - pad) {
      left = Math.max(pad, vw - popRect.width - pad);
    }

    setCoords({ top, left, ready: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popRef.current?.contains(target)) return;
      onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleScrollResize = (e: Event) => {
      if (popRef.current && e.target instanceof Node && popRef.current.contains(e.target)) return;
      onClose();
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleScrollResize);
    window.addEventListener('scroll', handleScrollResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleScrollResize);
      window.removeEventListener('scroll', handleScrollResize, true);
    };
  }, [open]);

  return coords;
}

function CalendarPanel({
  value,
  onSelect,
  onClear,
  maxDate,
}: {
  value: string;
  onSelect: (isoDate: string) => void;
  onClear?: () => void;
  maxDate?: string;
}) {
  const now = new Date();
  const parsed = parseDateStr(value);
  const maxParsed = parseDateStr(maxDate);
  const defaultYear = parsed?.year ?? maxParsed?.year ?? now.getFullYear();
  const defaultMonth = parsed?.month ?? maxParsed?.month ?? now.getMonth();
  const [viewYear, setViewYear] = useState(defaultYear);
  const [viewMonth, setViewMonth] = useState(defaultMonth);

  useEffect(() => {
    const p = parseDateStr(value);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  }, [value]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const currentYear = now.getFullYear();
  const maxYear = maxParsed ? maxParsed.year : currentYear + 5;
  const years: number[] = [];
  for (let y = maxYear; y >= 1920; y--) years.push(y);

  const atMaxMonth = !!(maxParsed && (viewYear > maxParsed.year || (viewYear === maxParsed.year && viewMonth >= maxParsed.month)));

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const nextMonth = () => {
    if (atMaxMonth) return;
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  return (
    <div className="space-y-3">
      {/* Month / Year Controls */}
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="Previous month"
          className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-600 transition-colors shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1.5 flex-1 justify-center">
          <select
            value={viewMonth}
            onChange={e => setViewMonth(Number(e.target.value))}
            aria-label="Select month"
            className="h-7 bg-slate-50 border border-slate-200 rounded-lg px-2 text-[11px] font-bold text-slate-700 focus:outline-none focus:border-primary"
          >
            {MONTHS.map((m, idx) => {
              if (maxParsed && viewYear === maxParsed.year && idx > maxParsed.month) return null;
              return <option key={m} value={idx}>{m}</option>;
            })}
          </select>
          <select
            value={viewYear}
            onChange={e => {
              const nextY = Number(e.target.value);
              setViewYear(nextY);
              if (maxParsed && nextY === maxParsed.year && viewMonth > maxParsed.month) {
                setViewMonth(maxParsed.month);
              }
            }}
            aria-label="Select year"
            className="h-7 bg-slate-50 border border-slate-200 rounded-lg px-2 text-[11px] font-bold text-slate-700 focus:outline-none focus:border-primary"
          >
            {years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={nextMonth}
          disabled={atMaxMonth}
          aria-label="Next month"
          className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-600 transition-colors shrink-0 disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Weekday Header */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map(d => (
          <div key={d} className="text-[10px] font-bold text-slate-400 py-1">{d}</div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: firstDayOfMonth }).map((_, i) => (
          <div key={`empty-${i}`} className="h-8" />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          if (maxDate && iso > maxDate) {
            return <div key={iso} className="h-8" />;
          }
          const isSelected = parsed && parsed.year === viewYear && parsed.month === viewMonth && parsed.day === day;
          const isToday = iso === todayIso;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelect(iso)}
              className={cn(
                'h-8 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center',
                isSelected
                  ? 'bg-primary text-white shadow-xs'
                  : isToday
                    ? 'bg-primary/10 text-primary ring-1 ring-primary/30 hover:bg-primary/15'
                    : 'text-slate-700 hover:bg-slate-100'
              )}
            >
              {day}
            </button>
          );
        })}
      </div>

      {/* Quick Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
        {(!maxDate || todayIso <= maxDate) ? (
          <button
            type="button"
            onClick={() => onSelect(todayIso)}
            className="text-[11px] font-bold text-primary hover:underline"
          >
            Today
          </button>
        ) : <span />}
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

interface DatePickerProps {
  value?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
  error?: boolean;
  clearable?: boolean;
  maxDate?: string;
  'aria-invalid'?: boolean;
  'aria-label'?: string;
}

export function DatePicker({
  value = '',
  onChange,
  onBlur,
  placeholder = 'Select date',
  className,
  error = false,
  clearable = false,
  maxDate,
  'aria-invalid': ariaInvalid,
  'aria-label': ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    onBlur?.();
  };

  const coords = usePopoverPosition(open, triggerRef, popRef, close);
  const display = formatDateDisplay(value);

  return (
    <>
      <div className="relative w-full">
        <button
          ref={triggerRef}
          type="button"
          aria-label={ariaLabel || placeholder}
          aria-invalid={ariaInvalid}
          onClick={() => setOpen(prev => !prev)}
          className={cn(
            'app-picker-trigger w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold flex items-center justify-between gap-2 transition-colors focus:outline-none focus:ring-2',
            error ? 'border-emergency focus:ring-emergency/20' : open ? 'border-primary ring-2 ring-primary/15' : 'border-slate-200 focus:ring-primary/15 focus:border-primary',
            display ? 'text-slate-700' : 'text-slate-400',
            className
          )}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{display || placeholder}</span>
          </span>
          {clearable && display && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear date"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                onBlur?.();
              }}
              className="p-0.5 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 shrink-0"
            >
              <X className="w-3 h-3" />
            </span>
          )}
        </button>
      </div>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={popRef}
          style={{ top: coords.top, left: coords.left }}
          className={cn(
            'fixed z-[9999] w-[280px] max-w-[calc(100vw-16px)] bg-white rounded-2xl border border-slate-200 shadow-xl p-3.5 transition-opacity duration-150',
            coords.ready ? 'opacity-100' : 'opacity-0'
          )}
        >
          <CalendarPanel
            value={value}
            maxDate={maxDate}
            onSelect={(iso) => {
              onChange(iso);
              setOpen(false);
              onBlur?.();
            }}
            onClear={clearable ? () => {
              onChange('');
              setOpen(false);
              onBlur?.();
            } : undefined}
          />
        </div>,
        document.body
      )}
    </>
  );
}

interface TimePickerProps {
  value?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
  error?: boolean;
  'aria-label'?: string;
}

export function TimePicker({
  value = '09:00',
  onChange,
  onBlur,
  placeholder = 'Select time',
  className,
  error = false,
  'aria-label': ariaLabel,
}: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    onBlur?.();
  };

  const coords = usePopoverPosition(open, triggerRef, popRef, close);
  const { hour24, minute } = parseTimeStr(value);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  const setTime = (nextH12: number, nextMin: number, nextPeriod: 'AM' | 'PM') => {
    let h24 = nextH12 % 12;
    if (nextPeriod === 'PM') h24 += 12;
    onChange(`${String(h24).padStart(2, '0')}:${String(nextMin).padStart(2, '0')}`);
  };

  const display = value ? formatTimeDisplay(value) : '';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel || placeholder}
        onClick={() => setOpen(prev => !prev)}
        className={cn(
          'app-picker-trigger w-full h-10 bg-slate-50 border rounded-xl px-3.5 text-xs font-semibold flex items-center justify-between gap-2 transition-colors focus:outline-none focus:ring-2',
          error ? 'border-emergency focus:ring-emergency/20' : open ? 'border-primary ring-2 ring-primary/15' : 'border-slate-200 focus:ring-primary/15 focus:border-primary',
          display ? 'text-slate-700' : 'text-slate-400',
          className
        )}
      >
        <span className="truncate">{display || placeholder}</span>
        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={popRef}
          style={{ top: coords.top, left: coords.left }}
          className={cn(
            'fixed z-[9999] w-[240px] max-w-[calc(100vw-16px)] bg-white rounded-2xl border border-slate-200 shadow-xl p-3 space-y-3 transition-opacity duration-150',
            coords.ready ? 'opacity-100' : 'opacity-0'
          )}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 border-b border-slate-100 pb-2.5">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-primary" />
              Select Time
            </span>
            <span className="text-[11px] font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full">
              {formatTimeDisplay(value || '09:00')}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 block text-center">Hr</span>
              <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5 custom-scrollbar">
                {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setTime(h, minute, period)}
                    className={cn(
                      'w-full py-1.5 rounded-xl text-[11px] font-bold transition-colors',
                      h12 === h ? 'bg-primary text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    {String(h).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 block text-center">Min</span>
              <div className="space-y-1">
                {[0, 15, 30, 45].map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTime(h12, m, period)}
                    className={cn(
                      'w-full py-1.5 rounded-xl text-[11px] font-bold transition-colors',
                      minute === m ? 'bg-primary text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    {String(m).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 block text-center">Period</span>
              <div className="space-y-1">
                {(['AM', 'PM'] as const).map(p => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setTime(h12, minute, p)}
                    className={cn(
                      'w-full py-1.5 rounded-xl text-[11px] font-bold transition-colors',
                      period === p ? 'bg-primary text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={close}
              className="px-4 h-8 bg-primary text-white rounded-xl text-xs font-bold hover:brightness-110 shadow-xs"
            >
              Done
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

interface DateTimePickerProps {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  clearable?: boolean;
  'aria-label'?: string;
}

export function DateTimePicker({
  value = '',
  onChange,
  placeholder = 'Select date & time',
  className,
  clearable = true,
  'aria-label': ariaLabel,
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const coords = usePopoverPosition(open, triggerRef, popRef, () => setOpen(false));

  const [datePart, timePartRaw] = (value || '').split('T');
  const timePart = (timePartRaw || '12:00').slice(0, 5);
  const { hour24, minute } = parseTimeStr(timePart);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  const updateDateTime = (nextDate: string, nextTime: string) => {
    if (!nextDate) {
      onChange('');
      return;
    }
    onChange(`${nextDate}T${nextTime}`);
  };

  const setTime = (nextH12: number, nextMin: number, nextPeriod: 'AM' | 'PM') => {
    let h24 = nextH12 % 12;
    if (nextPeriod === 'PM') h24 += 12;
    const nextTime = `${String(h24).padStart(2, '0')}:${String(nextMin).padStart(2, '0')}`;
    const baseDate = datePart || new Date().toISOString().split('T')[0];
    updateDateTime(baseDate, nextTime);
  };

  const displayDate = formatDateDisplay(datePart);
  const display = displayDate ? `${displayDate}, ${formatTimeDisplay(timePart)}` : '';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel || placeholder}
        onClick={() => setOpen(prev => !prev)}
        className={cn(
          'w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3.5 text-xs font-semibold flex items-center justify-between gap-2 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary',
          display ? 'text-slate-700' : 'text-slate-400',
          className
        )}
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{display || placeholder}</span>
        </span>
        {clearable && display && (
          <span
            role="button"
            tabIndex={-1}
            aria-label="Clear date and time"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="p-0.5 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 shrink-0"
          >
            <X className="w-3 h-3" />
          </span>
        )}
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={popRef}
          style={{ top: coords.top, left: coords.left }}
          className={cn(
            'fixed z-[9999] w-[290px] max-w-[calc(100vw-16px)] bg-white rounded-2xl border border-slate-200 shadow-xl p-3.5 space-y-3 transition-opacity duration-150',
            coords.ready ? 'opacity-100' : 'opacity-0'
          )}
        >
          <CalendarPanel
            value={datePart}
            onSelect={(iso) => updateDateTime(iso, timePart)}
          />

          <div className="pt-2.5 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Time
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  value={h12}
                  onChange={e => setTime(Number(e.target.value), minute, period)}
                  aria-label="Hour"
                  className="h-7 bg-slate-50 border border-slate-200 rounded-lg px-1.5 text-[11px] font-bold text-slate-700 focus:outline-none focus:border-primary"
                >
                  {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => (
                    <option key={h} value={h}>{String(h).padStart(2, '0')}</option>
                  ))}
                </select>
                <span className="text-xs font-bold text-slate-400">:</span>
                <select
                  value={minute}
                  onChange={e => setTime(h12, Number(e.target.value), period)}
                  aria-label="Minute"
                  className="h-7 bg-slate-50 border border-slate-200 rounded-lg px-1.5 text-[11px] font-bold text-slate-700 focus:outline-none focus:border-primary"
                >
                  {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map(m => (
                    <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setTime(h12, minute, period === 'AM' ? 'PM' : 'AM')}
                  className="h-7 px-2 bg-primary/10 text-primary rounded-lg text-[11px] font-bold hover:bg-primary/15"
                >
                  {period}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              {clearable ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
                >
                  Clear
                </button>
              ) : <span />}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3 h-7 bg-primary text-white rounded-lg text-[11px] font-bold hover:brightness-110"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
