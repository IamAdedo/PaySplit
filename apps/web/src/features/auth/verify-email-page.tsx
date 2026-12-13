'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { OtpInput } from '@/components/ui/otp-input';
import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { AuthLayout } from '@/features/auth/auth-layout';
import { api, tokenStorage } from '@/lib/api';

const DEFAULT_RESEND_COOLDOWN_SECONDS = 60;

function errorMessage(error: unknown, fallback: string): string | null {
  if (!error) return null;
  return error instanceof Error && error.message ? error.message : fallback;
}

export function VerifyEmailPage() {
  const router = useRouter();
  const pending = tokenStorage.getPendingSignup();
  const email = pending?.email ?? '';

  const [code, setCode] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const verify = useMutation({ mutationFn: api.verifyOtp });
  const resend = useMutation({ mutationFn: api.resendOtp });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((previous) => (previous > 0 ? previous - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (!email) {
    return (
      <AuthLayout>
        <div className="flex flex-col items-center space-y-4 text-center">
          <PaySplitLogo variant="dark" />
          <h1 id="auth-dialog-title" className="text-xl font-semibold text-ink">
            No pending email verification
          </h1>
          <p className="text-sm text-ink-muted">
            Please create an account first to receive your 6-digit verification code.
          </p>
          <Link href="/signup" className="w-full">
            <Button fullWidth>Go to Sign up</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  const handleVerify = (event: FormEvent): void => {
    event.preventDefault();
    if (code.length !== 6) {
      setValidationError('Please enter all 6 digits of your verification code.');
      return;
    }
    setValidationError(null);
    resend.reset();
    verify.mutate(
      { email, code },
      {
        onSuccess: ({ data }) => {
          tokenStorage.setSetupToken(data.setupToken);
          router.push('/set-password');
        },
      },
    );
  };

  const handleResend = (): void => {
    if (cooldown > 0 || resend.isPending) return;
    setValidationError(null);
    verify.reset();
    resend.mutate(
      { email },
      {
        onSuccess: () => setCooldown(DEFAULT_RESEND_COOLDOWN_SECONDS),
      },
    );
  };

  const error =
    validationError ??
    errorMessage(verify.error, 'Invalid or expired verification code.') ??
    errorMessage(resend.error, 'Unable to resend verification code right now.');
  const resendMessage = resend.isSuccess
    ? 'A new verification code has been sent to your email.'
    : null;

  return (
    <AuthLayout onClose={() => router.push('/signup')}>
      <div className="flex flex-col items-center text-center">
        <PaySplitLogo variant="dark" />
        <h1 id="auth-dialog-title" className="mt-4 text-2xl font-semibold tracking-tight text-ink">
          Please check your email
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          We&apos;ve sent a code to <span className="font-medium text-ink-label">{email}</span>
        </p>
        <p className="mt-2 text-xs text-ink-muted">
          Can&apos;t find it? Check your spam or junk folder, then mark it as not spam.
        </p>
      </div>

      <form onSubmit={handleVerify} className="mt-6 space-y-5">
        <OtpInput
          value={code}
          onChange={(value) => {
            setCode(value);
            setValidationError(null);
            verify.reset();
          }}
          disabled={verify.isPending}
          error={error ?? undefined}
        />

        {resendMessage && (
          <p className="text-center text-xs font-medium text-success">{resendMessage}</p>
        )}

        <p className="text-center text-sm text-ink-muted">
          Didn&apos;t get a code?{' '}
          <button
            type="button"
            onClick={handleResend}
            disabled={cooldown > 0 || resend.isPending}
            className="font-medium text-ink-label underline underline-offset-4 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Click to resend.'}
          </button>
        </p>

        <Button type="submit" fullWidth isLoading={verify.isPending}>
          Verify email
        </Button>
      </form>
    </AuthLayout>
  );
}
