'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { tokenStorage } from '@/lib/api';

interface StatusScreenProps {
  code?: string;
  title: string;
  description: string;
  action: ReactNode;
}

function StatusScreen({ code, title, description, action }: StatusScreenProps) {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-surface-subtle px-6 text-center"
    >
      {code && <p className="text-sm font-semibold text-brand-active">{code}</p>}
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h1>
      <p className="mt-3 max-w-md text-[15px] text-ink-secondary">{description}</p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">{action}</div>
    </main>
  );
}

const primaryAction =
  'inline-flex h-11 items-center justify-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const secondaryAction =
  'inline-flex h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 text-sm font-semibold text-ink-label hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

function HomeLink() {
  const isAuthenticated = tokenStorage.get() !== null;
  return (
    <Link href={isAuthenticated ? '/dashboard' : '/'} className={secondaryAction}>
      {isAuthenticated ? 'Back to dashboard' : 'Go to homepage'}
    </Link>
  );
}

/** A lazy chunk that no longer exists on the server (after a deploy) fails with one of these. */
const isChunkLoadError = (error: unknown) =>
  error instanceof Error &&
  /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(
    error.message,
  );

/** App Router error boundary: replaces Next's developer crash screen (reference RouteErrorPage). */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const staleBuild = isChunkLoadError(error);

  return (
    <StatusScreen
      title={staleBuild ? 'A new version is available' : 'Something went wrong'}
      description={
        staleBuild
          ? 'PaySplit was updated while you had it open. Reload to get the latest version.'
          : 'An unexpected error stopped this page from loading. Your money and data are safe. Please try again.'
      }
      action={
        <>
          <button
            type="button"
            onClick={() => (staleBuild ? window.location.reload() : retry())}
            className={primaryAction}
          >
            Reload page
          </button>
          <HomeLink />
        </>
      }
    />
  );
}
