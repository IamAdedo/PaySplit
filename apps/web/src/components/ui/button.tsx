import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'brand';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  isLoading?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  isLoading = false,
  fullWidth = false,
  className,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const resolved = variant === 'brand' ? 'primary' : variant;

  return (
    <button
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex h-[50px] items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60 sm:h-12',
        resolved === 'primary' &&
          'bg-brand text-white shadow-xs hover:bg-brand-hover active:bg-brand-active',
        resolved === 'secondary' &&
          'border border-border bg-surface text-ink-label hover:bg-surface-subtle active:bg-surface-muted',
        resolved === 'ghost' && 'bg-transparent text-ink-secondary hover:bg-surface-muted',
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {isLoading ? (
        <svg className="size-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3.5"
          />
          <path
            className="opacity-90"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v3.5a4.5 4.5 0 00-4.5 4.5H4z"
          />
        </svg>
      ) : null}
      {children}
    </button>
  );
}
