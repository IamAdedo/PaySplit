'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { AuthLayout } from '@/features/auth/auth-layout';
import { api, tokenStorage } from '@/lib/api';

/** Consumes the click-through link from the signup email and continues to set the password. */
export function VerifyEmailLinkPage({ token }: { token: string }) {
  const router = useRouter();
  const exchange = useQuery({
    queryKey: ['verify-email-link', token],
    queryFn: () => api.verifyEmailLink({ token }),
    retry: false,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!exchange.data) return;
    tokenStorage.setSetupToken(exchange.data.data.setupToken);
    router.replace('/set-password');
  }, [exchange.data, router]);

  return (
    <AuthLayout>
      <div className="flex flex-col items-center text-center">
        <PaySplitLogo variant="dark" />
        <h1 id="auth-dialog-title" className="mt-4 text-2xl font-semibold tracking-tight text-ink">
          {exchange.isError ? 'Link expired' : 'Verifying your email'}
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          {exchange.isError
            ? 'This verification link is invalid or has expired.'
            : 'One moment while we confirm your email address.'}
        </p>
      </div>

      {exchange.isError ? (
        <>
          <FormAlert
            className="mt-6"
            error={exchange.error}
            fallback="This verification link is invalid or expired."
          />
          <div className="mt-6">
            <Link href="/signup">
              <Button fullWidth>Start over</Button>
            </Link>
          </div>
        </>
      ) : (
        <div className="mt-8 flex justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-3 border-brand border-t-transparent" />
        </div>
      )}
    </AuthLayout>
  );
}
