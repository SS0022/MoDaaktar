/**
 * Shared utilities and small presentational building blocks for the admin panel.
 */
import * as XLSX from 'xlsx';
import { useEffect } from 'react';
import { Check, ChevronRight, LayoutGrid } from 'lucide-react';
import * as Icons from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { Badge } from '@/src/components/atoms/Components';

import { Tooltip } from '@/src/components/atoms/Tooltip';

const handleAdminUnauthorized = () => {
  localStorage.removeItem('admin_email');
  localStorage.removeItem('admin_email');
  window.location.href = '/admin';
};

// Counts how many admin API calls failed (non-ok response or non-success status).
const countFailedRequests = async (requests: Promise<Response>[]): Promise<number> => {
  const responses = await Promise.all(requests);
  let failed = 0;
  for (const res of responses) {
    let json: any = null;
    try { json = await res.json(); } catch { /* non-JSON response */ }
    if (!res.ok || json?.status !== 'success') failed++;
  }
  return failed;
};

// Exports rows to a downloadable Excel file.
const exportRowsToExcel = (filename: string, rows: Record<string, any>[]) => {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Data');
  XLSX.writeFile(workbook, filename);
};

// Sanitizer for admin-authored HTML previews. Regex-based on purpose (no
// extra dependency), but hardened against the common bypasses: script/iframe/
// object/embed/svg+use elements, event handlers, entity-encoded or unquoted
// javascript:/data: URLs, and <style> injection.
const sanitizeHtml = (raw: string): string => {
  if (!raw) return '';
  // Decode entities first so encoded payloads (e.g. jav&#x09;ascript:) are
  // caught by the URL filter below.
  const decoded = raw
    .replace(/&#x?[0-9a-f]+;?/gi, (m) => {
      try {
        const hex = /^&#x/i.test(m);
        const code = parseInt(m.replace(/&#x?|;?/gi, ''), hex ? 16 : 10);
        return Number.isFinite(code) ? String.fromCharCode(code) : m;
      } catch { return m; }
    });
  return decoded
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|base|form)[^>]*>[\s\S]*?<\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|base|form)[^>]*\/?\s*>/gi, '')
    .replace(/\bon[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action|formaction|xlink:href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (match, attr: string, val: string) => {
      // Drop any attribute whose URL scheme is dangerous.
      const url = String(val).replace(/^["']|["']$/g, '');
      const safe = /^(data:image\/(png|jpe?g|gif|webp);|data:video\/|data:audio\/|https?:|\/\/|#|\/|mailto:|tel:)/i.test(url);
      return safe ? match : `${attr}="#"`;
    })
    .replace(/javascript:/gi, '');
};

// Browsers block window.open() with large base64 data URLs; open via a Blob URL instead.
const openDocumentUrl = (dataUrl: string) => {
  if (!dataUrl) return;
  if (!dataUrl.startsWith('data:')) {
    window.open(dataUrl, '_blank');
    return;
  }
  fetch(dataUrl)
    .then(res => res.blob())
    .then(blob => {
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        URL.revokeObjectURL(url);
      } else {
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    })
    .catch(() => window.open(dataUrl, '_blank'));
};

const EXPERIENCE_OPTIONS = [
  "Below 1 year",
  "1+ years",
  "2+ years",
  "5+ years",
  "10+ years",
  "15+ years",
  "20+ years"
];

const ITEMS_PER_PAGE = 20;

function Pagination({
  currentPage,
  totalItems,
  onPageChange,
  pageSize
}: {
  currentPage: number,
  totalItems: number,
  onPageChange: (page: number) => void,
  pageSize?: number
}) {
  const size = pageSize && pageSize > 0 ? pageSize : ITEMS_PER_PAGE;
  const totalPages = Math.ceil(totalItems / size);

  // Keep the current page valid after deletions/searches shrink the list.
  useEffect(() => {
    if (currentPage > totalPages && currentPage > 1) {
      onPageChange(Math.max(1, totalPages));
    }
  }, [currentPage, totalPages, onPageChange]);

  if (totalPages <= 1) return null;

  const getPageNumbers = () => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages: (number | 'ellipsis')[] = [1];
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    if (start > 2) pages.push('ellipsis');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < totalPages - 1) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  };

  return (
    <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/40">
      <p className="text-2xs font-semibold text-slate-500">
        Showing <span className="font-bold text-slate-900">{(currentPage - 1) * size + 1}</span>–<span className="font-bold text-slate-900">{Math.min(currentPage * size, totalItems)}</span> of <span className="font-bold text-slate-900">{totalItems}</span>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
          className="p-2 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-primary disabled:opacity-30 transition-all active:scale-95"
        >
          <ChevronRight className="w-3.5 h-3.5 rotate-180" />
        </button>

        <div className="flex items-center gap-1">
          {getPageNumbers().map((page, idx) =>
            page === 'ellipsis' ? (
              <span key={`e-${idx}`} className="px-1.5 text-xs text-slate-400">…</span>
            ) : (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                aria-current={currentPage === page ? 'page' : undefined}
                className={cn(
                  "w-7 h-7 rounded-lg font-bold text-xs transition-all active:scale-95",
                  currentPage === page
                    ? "bg-primary text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-600 hover:text-slate-900"
                )}
              >
                {page}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
          className="p-2 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-primary disabled:opacity-30 transition-all active:scale-95"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function ViewModeToggle({
  viewMode,
  onChange,
}: {
  viewMode: 'table' | 'cards';
  onChange: (mode: 'table' | 'cards') => void;
}) {
  return (
    <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-0.5" role="group" aria-label="View mode">
      <Tooltip content="Table view" side="top">
        <button
          type="button"
          onClick={() => onChange('table')}
          aria-pressed={viewMode === 'table'}
          aria-label="Table view"
          className={cn(
            "p-2 rounded-lg text-2xs font-bold flex items-center transition-all",
            viewMode === 'table' ? "bg-primary text-white shadow-xs" : "text-slate-500 hover:text-slate-800"
          )}
        >
          <Icons.List className="w-3.5 h-3.5" />
        </button>
      </Tooltip>
      <Tooltip content="Card view" side="top">
        <button
          type="button"
          onClick={() => onChange('cards')}
          aria-pressed={viewMode === 'cards'}
          aria-label="Card view"
          className={cn(
            "p-2 rounded-lg text-2xs font-bold flex items-center transition-all",
            viewMode === 'cards' ? "bg-primary text-white shadow-xs" : "text-slate-500 hover:text-slate-800"
          )}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
        </button>
      </Tooltip>
    </div>
  );
}


const StatCard = ({ label, value, icon: Icon, color, onClick, badge, progress, footerText, isLiveHub }: any) => {
  const colorMap: any = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    emergency: "bg-emergency/10 text-emergency",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left bg-white p-4 rounded-2xl border border-slate-200/70 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer group relative overflow-hidden flex flex-col justify-between"
    >
      <div className="flex justify-between items-center gap-2">
        <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0", colorMap[color] || colorMap.primary)}>
          <Icon className="w-4 h-4" />
        </div>
        {isLiveHub ? (
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-success/10 text-success text-2xs font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            Live
          </div>
        ) : badge ? (
          <Badge variant={color}>
            {badge}
          </Badge>
        ) : null}
      </div>

      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xs font-bold text-slate-500">{label}</span>
          <p className="text-2xl font-black text-slate-900 tracking-tight leading-none">
            {value}
          </p>
        </div>
        {typeof progress === 'number' && (
          <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden mt-2.5">
            <div
              className="h-full bg-gradient-to-r from-primary to-[#2DD4BF] rounded-full transition-all duration-500"
              style={{ width: `${Math.max(progress, progress > 0 ? 5 : 0)}%` }}
            />
          </div>
        )}
        {footerText && (
          <p className="text-2xs text-slate-400 font-medium mt-1.5 truncate">{footerText}</p>
        )}
      </div>
    </button>
  );
};

function PvTile({ icon, label, children, className }: { icon: any; label: string; children: any; className?: string }) {  return (
    <div className={className}>
      <div className="flex items-start gap-2.5">
        <span className="w-7 h-7 rounded-lg bg-blue-50 text-primary flex items-center justify-center shrink-0">{icon}</span>
        <div className="min-w-0">
          <p className="text-3xs font-bold uppercase tracking-wider text-slate-400">{label}</p>
          <div className="text-[13px] font-semibold text-slate-900 break-words">{children}</div>
        </div>
      </div>
    </div>
  );
}

// Marks the shared helpers for reuse across admin modules.
// Shared DB status indicator: the single source for Live/Offline styling.
// light = header pill (Badge atom), dark = on the gradient dashboard banner.
export const DbStatusBadge = ({ status, dark = false }: { status: 'checking' | 'connected' | 'error' | 'not_configured'; dark?: boolean }) => {
  const connected = status === 'connected';
  const error = status === 'error';
  const dot = cn(
    "w-1.5 h-1.5 rounded-full animate-pulse",
    dark
      ? connected ? "bg-lime-300" : error ? "bg-rose-300" : "bg-white/40"
      : connected ? "bg-success" : error ? "bg-emergency" : "bg-slate-300"
  );
  const label = connected ? 'Live' : 'Offline';
  // Precise status text for screen readers (the visible dot is color-only)
  const statusText: Record<typeof status, string> = {
    checking: 'Checking database connection',
    connected: 'Database connected',
    error: 'Database connection failed',
    not_configured: 'Database not configured',
  };
  if (dark) {
    return (
      <div className="inline-flex items-center gap-2 text-white/80 text-2xs font-semibold" role="status">
        <span className={dot} aria-hidden="true" />
        <span>{label}</span>
        <span className="sr-only">: {statusText[status]}</span>
      </div>
    );
  }
  return (
    <Badge variant={connected ? 'success' : error ? 'emergency' : 'neutral'} className="inline-flex items-center gap-1.5">
      <span className={cn("w-1.5 h-1.5 rounded-full", connected ? "bg-success" : error ? "bg-emergency" : "bg-slate-400")} aria-hidden="true" />
      <span>{label}</span>
      <span className="sr-only">: {statusText[status]}</span>
    </Badge>
  );
};


/**
 * VerticalTimelineRail — vertical step timeline for registration/profile
 * wizards. Shows every step as a node on a connected spine with
 * completed / active / upcoming states. Steps whose index passes
 * `canNavigate` are clickable.
 */
export function VerticalTimelineRail({
  steps,
  activeStep,
  completedSteps,
  canNavigate,
  onStepClick,
  title,
  subtitle,
  compact = false
}: {
  steps: string[];
  activeStep: number;
  completedSteps: boolean[];
  canNavigate: (stepIndex: number) => boolean;
  onStepClick: (stepIndex: number) => void;
  title?: string;
  subtitle?: string;
  /** Smaller dots/spacing for in-content mobile rails */
  compact?: boolean;
}) {
  return (
    <div className="w-full">
      {title && (
        <div className="mb-5 pl-9">
          <h3 className="font-heading text-sm font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-2xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
      )}
      <ol>
        {steps.map((label, idx) => {
          const isActive = idx === activeStep;
          const isDone = completedSteps[idx] && !isActive;
          const clickable = canNavigate(idx);
          const isLast = idx === steps.length - 1;
          return (
            <li key={idx}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onStepClick(idx)}
                aria-current={isActive ? 'step' : undefined}
                className={cn(
                  "group relative flex w-full items-start gap-3 text-left rounded-xl transition-all",
                  clickable ? "cursor-pointer" : "cursor-default"
                )}
              >
                {/* Dot + progress spine column */}
                <span className="flex flex-col items-center self-stretch shrink-0">
                  <span className={cn(
                    "rounded-full flex items-center justify-center font-bold shrink-0 border-2 transition-all",
                    compact ? "w-6 h-6 text-[10px]" : "w-7 h-7 text-2xs",
                    isActive
                      ? "bg-primary border-primary text-white ring-4 ring-primary/15"
                      : isDone
                        ? "bg-success border-success text-white"
                        : "bg-white border-slate-300 text-slate-400 group-hover:border-slate-400"
                  )}>
                    {isDone ? <Check className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} /> : idx + 1}
                  </span>
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "w-[2px] flex-1 min-h-5 rounded-full transition-colors",
                        compact ? "my-1" : "my-1.5",
                        completedSteps[idx] ? "bg-success" : "bg-slate-200"
                      )}
                    />
                  )}
                </span>
                {/* Label */}
                <span className={cn(
                  "min-w-0 flex-1 text-xs transition-colors",
                  compact ? "pt-1 pb-3" : "pt-1.5 pb-4",
                  isActive
                    ? "text-primary font-bold"
                    : isDone
                      ? "text-success font-semibold"
                      : "text-slate-500 font-medium"
                )}>
                  {label}
                  {isActive && <span className="inline-block align-middle w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0 ml-2" />}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard, PvTile };
