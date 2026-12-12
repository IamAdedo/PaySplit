'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { RouteFallback } from '@/components/route-fallback';
import { adminTokenStorage, tokenStorage } from '@/lib/api';

/** Where /login sends the user back to after signing in. */
export interface LoginLocationState {
  from?: string;
}

type SessionStatus = 'checking' | 'signed-in' | 'signed-out';

const readAccessToken = () => tokenStorage.get()?.accessToken ?? null;
const readAdminToken = () => adminTokenStorage.get();

/**
 * The reference reads the session from its AuthProvider. Our session is the token
 * in localStorage (there is no auth context), so guards check that token after
 * mount; the server render shows the fallback until the client knows the answer.
 */
function useStoredSession(readToken: () => string | null): SessionStatus {
  const [status, setStatus] = useState<SessionStatus>('checking');

  useEffect(() => {
    setStatus(readToken() ? 'signed-in' : 'signed-out');
  }, [readToken]);

  return status;
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useStoredSession(readAccessToken);

  useEffect(() => {
    if (status !== 'signed-out') return;
    const search = typeof window === 'undefined' ? '' : window.location.search;
    const state: LoginLocationState = { from: `${pathname}${search}` };
    router.replace(`/login?from=${encodeURIComponent(state.from ?? pathname)}`);
  }, [status, router, pathname]);

  if (status !== 'signed-in') return <RouteFallback />;
  return <>{children}</>;
}

/** Only admins; everyone else is sent to their own home. Mirrors the reference AdminRoute. */
export function AdminRoute({ children }: { children: ReactNode }) {
  const router = useRouter();
  const status = useStoredSession(readAdminToken);

  useEffect(() => {
    if (status === 'signed-out') router.replace('/admin/login');
  }, [status, router]);

  if (status !== 'signed-in') return <RouteFallback />;
  return <>{children}</>;
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const router = useRouter();
  const status = useStoredSession(readAccessToken);

  useEffect(() => {
    // A failed session check (offline, 5xx) still lets guest pages such as /login render.
    if (status === 'signed-in') router.replace('/dashboard');
  }, [status, router]);

  // Render guest pages while the check runs so the landing page keeps its SSR output;
  // signed-in visitors are redirected by the effect above.
  if (status === 'signed-in') return <RouteFallback />;
  return <>{children}</>;
}
