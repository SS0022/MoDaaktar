import React, { ReactNode } from 'react';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface BadgeProps {
  children: ReactNode;
  variant?: 'primary' | 'success' | 'emergency' | 'neutral';
  className?: string;
  key?: string | number;
}

export function Badge({ children, variant = 'neutral', className }: BadgeProps) {
  const variants = {
    primary: 'bg-primary/10 text-primary border-primary/20',
    success: 'bg-success/10 text-success border-success/20',
    emergency: 'bg-emergency/10 text-emergency border-emergency/20',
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
