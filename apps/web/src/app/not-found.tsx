'use client';

import Link from 'next/link';

import { tokenStorage } from '@/lib/api';

const primaryAction =
  'inline-flex h-11 items-center justify-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const secondaryAction =
  'inline-flex h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 text-sm font-semibold text-ink-label hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

export default function NotFoundPage() {
  const isAuthenticated = tokenStorage.get() !== null;

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-surface-subtle px-6 text-center"
    >
      <p className="text-sm font-semibold text-brand-active">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-md text-[15px] text-ink-secondary">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link href={isAuthenticated ? '/dashboard' : '/'} className={secondaryAction}>
          {isAuthenticated ? 'Back to dashboard' : 'Go to homepage'}
        </Link>
        <Link href={isAuthenticated ? '/plan' : '/login'} className={primaryAction}>
          {isAuthenticated ? 'Manage split rules' : 'Sign in'}
        </Link>
      </div>
    </main>
  );
}
