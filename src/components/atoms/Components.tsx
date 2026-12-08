import React, { Component, ReactNode, useEffect, useRef } from 'react';
import { Check, Minus, X, Loader2, AlertTriangle } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface BadgeProps {
  children: ReactNode;
  variant?: 'primary' | 'success' | 'emergency' | 'warning' | 'neutral';
  className?: string;
  key?: string | number;
}

export function Badge({ children, variant = 'neutral', className }: BadgeProps) {
  const variants = {
    primary: 'bg-primary/10 text-primary border-primary/20',
    success: 'bg-success/10 text-success border-success/20',
    emergency: 'bg-emergency/10 text-emergency border-emergency/20',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    neutral: 'bg-black/5 text-text-secondary border-black/10',
  };

  return (
    <span className={cn(
      "px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border",
      variants[variant],
      className
    )}>
      {children}
    </span>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'success' | 'emergency' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
};

export function Button({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  fullWidth = false,
  className,
  disabled,
  loading,
  ...props 
}: ButtonProps & { loading?: boolean }) {
  const variants = {
    primary: 'bg-primary text-white hover:opacity-90',
    success: 'bg-success text-white hover:opacity-90',
    emergency: 'bg-emergency text-white hover:bg-red-700',
    outline: 'bg-transparent border-2 border-primary text-primary hover:bg-primary/5',
    ghost: 'bg-transparent text-text-secondary hover:bg-black/5',
  };

  const sizes = {
    sm: 'py-1.5 px-3 text-sm',
    md: 'py-2.5 px-5 text-base',
    lg: 'py-3.5 px-7 text-lg font-bold',
  };

  return (
    <button 
      className={cn(
        "rounded-xl font-semibold transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none",
        variants[variant],
        sizes[size],
        fullWidth && "w-full",
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
      ) : children}
    </button>
  );
}

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  indeterminate?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function Checkbox({
  checked,
  onChange,
  indeterminate = false,
  disabled = false,
  'aria-label': ariaLabel,
  className,
  size = 'sm',
}: CheckboxProps) {
  const isActive = checked || indeterminate;
  return (
    <label
      className={cn(
        "relative inline-flex items-center justify-center shrink-0 select-none",
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
        className
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        className={cn(
          "flex items-center justify-center rounded-md border transition-all duration-150",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-primary/25",
          size === 'md' ? "w-5 h-5" : "w-4 h-4",
          isActive
            ? "bg-primary border-primary text-white shadow-xs"
            : "bg-white border-slate-300 hover:border-primary/60"
        )}
      >
        {indeterminate && !checked ? (
          <Minus className={size === 'md' ? "w-3.5 h-3.5 stroke-[3]" : "w-3 h-3 stroke-[3]"} />
        ) : checked ? (
          <Check className={size === 'md' ? "w-3.5 h-3.5 stroke-[3]" : "w-3 h-3 stroke-[3]"} />
        ) : null}
      </span>
    </label>
  );
}

// Official WhatsApp glyph (Simple Icons path, brand-accurate silhouette)
export function WhatsAppIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

// Prominent, brand-green WhatsApp action button (wa.me deep link)
export function WhatsAppButton({
  phone,
  message,
  className,
  label = 'WhatsApp',
  onClick,
}: {
  phone: string;
  message?: string;
  className?: string;
  label?: string;
  onClick?: () => void;
}) {
  const digits = String(phone || '').replace(/\D/g, '');
  const waNumber = digits.length === 10 ? `91${digits}` : digits;
  const href = `https://wa.me/${waNumber}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 bg-[#25D366] text-white font-bold rounded-xl active:scale-95 transition-all shadow-sm shadow-[#25D366]/30 hover:brightness-105",
        className || "h-11 px-4 text-xs"
      )}
      aria-label={label}
    >
      <WhatsAppIcon className="w-4 h-4" />
      {label}
    </a>
  );
}

/**
 * Brand logo with a built-in fallback rule: if no logo is uploaded (or the
 * language-specific variant is missing), render the default branded mark —
 * a primary-colored tile with the first letter of the org name. Use this
 * everywhere a brand logo is shown (header, footer, etc.) so the fallback
 * behavior lives in exactly one place.
 */
export function BrandLogo({
  src,
  alt,
  className,
  fallbackClassName,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
}) {
  if (src) {
    return <BrandAssetImage src={src} alt={alt} className={className} />;
  }
  return (
    <div
      aria-label={alt}
      className={cn(
        'bg-primary flex items-center justify-center shadow-sm shadow-primary/20 select-none',
        className,
        fallbackClassName
      )}
    >
      <span className="text-white font-bold leading-none">
        {(alt || 'M').trim().charAt(0).toUpperCase() || 'M'}
      </span>
    </div>
  );
}

/**
 * Renders brand logos and animations, using `<object type="image/svg+xml">` for SVGs
 * so CSS, SMIL, and scripted SVG animations play properly while falling back to `<img>`.
 */
export function BrandAssetImage({
  src,
  alt,
  className,
  onLoadDimensions,
}: {
  src: string;
  alt: string;
  className?: string;
  onLoadDimensions?: (dims: { width: number; height: number } | null) => void;
}) {
  const isSvg = /\.svg(\?.*)?$/i.test(src) || src.startsWith('data:image/svg+xml');
  if (isSvg) {
    return (
      <object
        data={src}
        type="image/svg+xml"
        aria-label={alt}
        className={cn("pointer-events-none", className)}
        onLoad={(e) => {
          if (!onLoadDimensions) return;
          try {
            const doc = e.currentTarget.contentDocument;
            const svgEl = doc?.querySelector('svg');
            if (svgEl) {
              const vb = svgEl.viewBox?.baseVal;
              const w = Math.round(svgEl.width?.baseVal?.value || vb?.width || e.currentTarget.clientWidth || 0);
              const h = Math.round(svgEl.height?.baseVal?.value || vb?.height || e.currentTarget.clientHeight || 0);
              onLoadDimensions(w > 0 && h > 0 ? { width: w, height: h } : null);
            }
          } catch {
            // Cross-origin SVG; dimensions unavailable
          }
        }}
      >
        <img src={src} alt={alt} className={className} />
      </object>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onLoad={(e) => {
        if (onLoadDimensions && e.currentTarget.naturalWidth > 0) {
          onLoadDimensions({
            width: e.currentTarget.naturalWidth,
            height: e.currentTarget.naturalHeight,
          });
        }
      }}
      onError={(e) => { e.currentTarget.style.display = 'none'; }}
    />
  );
}

// Status toggle switch (verified / active) — one consistent control for all
// admin status toggles. `color` picks the semantic accent.
export function VerifySwitch({
  checked,
  onChange,
  label = 'Verified',
  title,
  color = 'success',
  loading = false,
}: {
  checked: boolean;
  onChange: () => void;
  label?: string;
  title?: string;
  color?: 'success' | 'primary';
  loading?: boolean;
}) {
  const activeText = color === 'primary' ? 'text-primary' : 'text-success';
  const activeBg = color === 'primary' ? 'bg-primary' : 'bg-success';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-busy={loading || undefined}
      disabled={loading}
      title={loading ? 'Updating...' : (title || (checked ? 'Revoke Verification' : 'Verify'))}
      onClick={onChange}
      className={cn(
        "inline-flex items-center gap-2 px-1.5 py-0.5 rounded-lg transition-all hover:bg-slate-100/80",
        checked ? activeText : "text-slate-500",
        loading && "opacity-60 cursor-wait hover:bg-transparent"
      )}
    >
      <span
        className={cn(
          "relative inline-flex items-center w-9 h-5 rounded-full transition-colors duration-200 p-0.5 shrink-0",
          checked ? activeBg : "bg-slate-200"
        )}
      >
        <span
          className={cn(
            "w-4 h-4 rounded-full bg-white shadow-xs flex items-center justify-center transition-transform duration-200",
            checked ? cn("translate-x-4", activeText) : "translate-x-0 text-slate-400"
          )}
        >
          {loading ? (
            <Loader2 className="w-2.5 h-2.5 animate-spin" />
          ) : checked ? (
            <Check className="w-2.5 h-2.5 stroke-[3]" />
          ) : (
            <X className="w-2.5 h-2.5 stroke-[2.5]" />
          )}
        </span>
      </span>
      {label && <span className="text-2xs font-bold">{label}</span>}
    </button>
  );
}

/**
 * Accessibility wrapper for modals/dialogs. Render it inside the modal's
 * conditional (so it mounts/unmounts with the overlay) and wrap the overlay:
 *
 *   {open && (
 *     <FocusTrap onClose={() => setOpen(false)}>
 *       <div className="fixed inset-0 ..." onClick={...}> ... </div>
 *     </FocusTrap>
 *   )}
 *
 * On mount it moves focus to the first focusable element inside the dialog,
 * traps Tab focus while open, closes on Escape, and restores focus to the
 * previously focused element on unmount. It renders a `display: contents`
 * div, so it never affects layout.
 */
export function FocusTrap({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const selector = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';
    const getFocusables = (): HTMLElement[] =>
      (Array.from(container.querySelectorAll(selector)) as HTMLElement[]).filter(
        (el: HTMLElement) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement
      );

    getFocusables()[0]?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const list = getFocusables();
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !container.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !container.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      previouslyFocused?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}

/**
 * Standard empty-state block used across tables, card grids, dropdowns and
 * section placeholders. Render it inside the section's own wrapper
 * (`<td colSpan={n}>`, `<div className="col-span-full py-12">`, etc.).
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  tone = 'neutral',
  size = 'sm',
}: {
  icon?: any;
  title: string;
  description?: string;
  tone?: 'neutral' | 'success' | 'primary';
  size?: 'sm' | 'lg';
}) {
  const tones = {
    neutral: 'bg-slate-100 text-slate-400',
    success: 'bg-success/10 text-success',
    primary: 'bg-primary/10 text-primary',
  };
  const isLarge = size === 'lg';

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      {Icon && (
        <div
          className={cn(
            'flex items-center justify-center shrink-0 border shadow-inner',
            isLarge ? 'w-20 h-20 rounded-[28px] mb-2' : 'w-10 h-10 rounded-xl',
            tones[tone],
            isLarge ? 'border-slate-200' : 'border-transparent'
          )}
        >
          <Icon className={isLarge ? 'w-9 h-9' : 'w-5 h-5'} />
        </div>
      )}
      <div>
        <p className={cn('font-bold text-slate-500', isLarge ? 'text-xl text-slate-900' : 'text-xs')}>{title}</p>
        {description && (
          <p className={cn('text-slate-400 mt-0.5 leading-relaxed', isLarge ? 'text-xs max-w-sm mx-auto font-medium' : 'text-2xs max-w-xs mx-auto')}>
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Section-level error boundary. Wrap individual admin sections (dashboard,
 * entity managers, forms, ...) so a crash in one section shows a compact
 * inline fallback instead of taking down the whole panel. Remount (or change
 * the `key`) to reset. "Try again" clears the error and re-renders children.
 */
export class SectionErrorBoundary extends Component<
  { children: ReactNode; label?: string },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    const label = this.props.label ? ` "${this.props.label}"` : '';
    console.error(`Error in admin section${label}:`, error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center gap-4 min-h-[40vh] text-center p-8">
          <div className="w-12 h-12 bg-emergency/10 text-emergency rounded-2xl flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              {this.props.label ? `${this.props.label} failed to load` : 'This section failed to load'}
            </p>
            <p className="text-xs text-slate-500 mt-1">The rest of the panel is still working. You can retry this section.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-9 px-5 text-xs"
            onClick={() => this.setState({ hasError: false })}
          >
            Try again
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
