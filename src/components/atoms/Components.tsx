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

export function WhatsAppIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.328-1.766-.656-3.094-1.344-5.109-4.469-5.266-4.672-.156-.203-1.266-1.688-1.266-3.219s.797-2.281 1.078-2.594c.281-.313.625-.391.828-.391.203 0 .406 0 .594.016.188 0 .453-.078.703.531.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.094.203-.141.328-.281.5-.141.172-.297.391-.422.516-.141.141-.281.297-.125.578.156.281.703 1.156 1.516 1.875 1.047.922 1.922 1.219 2.203 1.359.281.141.438.125.609-.063.172-.188.719-.844.906-1.125.188-.281.391-.234.656-.141.266.094 1.703.813 2 .953.297.141.484.219.563.344.078.125.078.719-.172 1.422z" />
    </svg>
  );
}
