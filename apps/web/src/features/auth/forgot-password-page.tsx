'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { OtpInput } from '@/components/ui/otp-input';
import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { AuthLayout } from '@/features/auth/auth-layout';
import { PasswordRules } from '@/features/auth/password-rules';
import { api } from '@/lib/api';

const RESEND_COOLDOWN_SECONDS = 60;

type Step = 'email' | 'code' | 'reset' | 'done';

const emailSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

const resetSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(
        passwordRegex,
        'Password must include uppercase, lowercase, number, and special character',
      ),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeValidationError, setCodeValidationError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const sendCode = useMutation({
    mutationFn: (address: string) => api.forgotPassword({ email: address }),
  });
  const resetPassword = useMutation({
    mutationFn: (input: { email: string; code: string; password: string }) =>
      api.resetPassword(input),
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((previous) => (previous > 0 ? previous - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const emailForm = useForm<z.infer<typeof emailSchema>>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: '' },
  });

  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const newPasswordValue = useWatch({ control: resetForm.control, name: 'newPassword' });

  const handleSendCode = (values: z.infer<typeof emailSchema>): void => {
    sendCode.mutate(values.email, {
      onSuccess: () => {
        setEmail(values.email);
        setCooldown(RESEND_COOLDOWN_SECONDS);
        setStep('code');
      },
    });
  };

  const handleVerifyCode = (event: FormEvent): void => {
    event.preventDefault();
    if (code.length !== 6) {
      setCodeValidationError('Please enter all 6 digits of your reset code.');
      return;
    }
    // Our reset-password endpoint takes the code with the new password, so the
    // code is validated server-side at the reset step.
    setCodeValidationError(null);
    setStep('reset');
  };

  const handleResendCode = (): void => {
    if (cooldown > 0 || sendCode.isPending) return;
    setCodeValidationError(null);
    sendCode.mutate(email, { onSuccess: () => setCooldown(RESEND_COOLDOWN_SECONDS) });
  };

  const handleResetPassword = (values: z.infer<typeof resetSchema>): void => {
    resetPassword.mutate(
      { email, code, password: values.newPassword },
      { onSuccess: () => setStep('done') },
    );
  };

  const codeError =
    codeValidationError ?? (sendCode.error ? 'Unable to resend reset code.' : null) ?? undefined;

  return (
    <AuthLayout onClose={() => router.push('/login')}>
      {step === 'email' ? (
        <>
          <div className="flex flex-col items-center text-center">
            <PaySplitLogo variant="dark" />
            <h1
              id="auth-dialog-title"
              className="mt-4 text-2xl font-semibold tracking-tight text-ink"
            >
              Forgot password?
            </h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Enter your email address and we&apos;ll send you a 6-digit reset code.
            </p>
          </div>

          <form
            onSubmit={emailForm.handleSubmit(handleSendCode)}
            className="mt-6 space-y-4"
            noValidate
          >
            <FormAlert error={sendCode.error} fallback="Unable to send reset code." />

            <FormInput
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="Enter your email"
              error={emailForm.formState.errors.email?.message}
              {...emailForm.register('email')}
            />

            <div className="space-y-3 border-t border-border-subtle pt-4">
              <Button type="submit" fullWidth isLoading={sendCode.isPending}>
                Send reset code
              </Button>
              <p className="text-center text-sm text-ink-muted">
                Remember your password?{' '}
                <Link href="/login" className="font-semibold text-brand hover:text-brand-hover">
                  Back to Sign in
                </Link>
              </p>
            </div>
          </form>
        </>
      ) : null}

      {step === 'code' ? (
        <>
          <div className="flex flex-col items-center text-center">
            <PaySplitLogo variant="dark" />
            <h1
              id="auth-dialog-title"
              className="mt-4 text-2xl font-semibold tracking-tight text-ink"
            >
              Check your email
            </h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              We sent a 6-digit reset code to{' '}
              <span className="font-medium text-ink-label">{email}</span>
            </p>
          </div>

          <form onSubmit={handleVerifyCode} className="mt-6 space-y-5">
            <OtpInput
              value={code}
              onChange={(value) => {
                setCode(value);
                setCodeValidationError(null);
              }}
              error={codeError}
            />

            <p className="text-center text-sm text-ink-muted">
              Didn&apos;t get a code?{' '}
              <button
                type="button"
                onClick={handleResendCode}
                disabled={cooldown > 0 || sendCode.isPending}
                className="font-medium text-ink-label underline underline-offset-4 hover:text-ink disabled:opacity-50"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Click to resend.'}
              </button>
            </p>

            <Button type="submit" fullWidth>
              Verify code
            </Button>
          </form>
        </>
      ) : null}

      {step === 'reset' ? (
        <>
          <div className="flex flex-col items-center text-center">
            <PaySplitLogo variant="dark" />
            <h1
              id="auth-dialog-title"
              className="mt-4 text-2xl font-semibold tracking-tight text-ink"
            >
              Set new password
            </h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Choose a new strong password for your account.
            </p>
          </div>

          <form
            onSubmit={resetForm.handleSubmit(handleResetPassword)}
            className="mt-6 space-y-4"
            noValidate
          >
            <FormAlert error={resetPassword.error} fallback="Unable to reset password." />

            <FormInput
              label="New Password"
              type="password"
              autoComplete="new-password"
              placeholder="Enter new password"
              error={resetForm.formState.errors.newPassword?.message}
              {...resetForm.register('newPassword')}
            />

            <PasswordRules password={newPasswordValue} />

            <FormInput
              label="Confirm New Password"
              type="password"
              autoComplete="new-password"
              placeholder="Confirm new password"
              error={resetForm.formState.errors.confirmPassword?.message}
              {...resetForm.register('confirmPassword')}
            />

            <div className="border-t border-border-subtle pt-4">
              <Button type="submit" fullWidth isLoading={resetPassword.isPending}>
                Reset password
              </Button>
            </div>
          </form>
        </>
      ) : null}

      {step === 'done' ? (
        <div className="flex flex-col items-center space-y-4 py-2 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h1 id="auth-dialog-title" className="text-2xl font-semibold tracking-tight text-ink">
            Password updated
          </h1>
          <p className="text-sm text-ink-muted">
            Your password has been reset successfully. You can now sign in with your new password.
          </p>
          <Button fullWidth onClick={() => router.push('/login')}>
            Back to Sign in
          </Button>
        </div>
      ) : null}
    </AuthLayout>
  );
}
