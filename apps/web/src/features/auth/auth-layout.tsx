'use client';

import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import type { ReactNode } from 'react';

import { LandingPage } from '@/components/marketing/landing-page';
import { useDialog } from '@/lib/use-dialog';
import { cn } from '@/lib/utils';

interface AuthLayoutProps {
  children: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg';
  showCloseButton?: boolean;
  onClose?: () => void;
  closeTo?: string;
}

export function AuthLayout({
  children,
  maxWidth = 'md',
  showCloseButton = true,
  onClose,
  closeTo = '/',
}: AuthLayoutProps) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);

  const handleClose = (): void => {
    if (onClose) {
      onClose();
      return;
    }
    router.push(closeTo);
  };
  useDialog(panelRef, { onClose: showCloseButton ? handleClose : undefined });

  return (
    <div className="relative min-h-screen w-full">
      {/* Landing Page rendered underneath (desktop only; the mobile frames are full-screen pages) */}
      <div aria-hidden="true" inert className="pointer-events-none hidden select-none sm:block">
        <LandingPage />
      </div>

      {/*
        On phones (< sm, the 390px frames) the dialog is a full-screen page with 16px gutters.
        From sm up it stays the modal card over the landing page.
      */}
      <div
        onClick={showCloseButton ? handleClose : undefined}
        className="fixed inset-0 z-50 flex animate-overlay-in items-center justify-center overflow-y-auto bg-surface sm:bg-[#02060B]/55 sm:p-6 sm:backdrop-blur-md"
      >
        <main
          ref={panelRef}
          id="main-content"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
          onClick={(event) => event.stopPropagation()}
          className={cn(
            'relative flex min-h-dvh w-full animate-dialog-in flex-col bg-surface px-4 outline-none',
            // Leave room for the mobile back button.
            showCloseButton ? 'pb-6 pt-16' : 'py-6',
            'sm:my-auto sm:block sm:min-h-0 sm:rounded-2xl sm:border sm:border-border-subtle sm:p-8 sm:shadow-[0_24px_64px_rgba(0,0,0,0.45)]',
            maxWidth === 'sm' && 'sm:max-w-[420px]',
            maxWidth === 'md' && 'sm:max-w-[460px]',
            maxWidth === 'lg' && 'sm:max-w-[600px]',
          )}
        >
          {showCloseButton ? (
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="absolute left-2 top-2 flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink sm:left-auto sm:right-3 sm:top-3"
            >
              {/* Back arrow on phones, close X from sm up. */}
              <svg
                className="sm:hidden"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
              <svg
                className="hidden sm:block"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
