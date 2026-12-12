'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { AuthLayout } from '@/features/auth/auth-layout';
import { PasswordRules } from '@/features/auth/password-rules';
import { api, tokenStorage } from '@/lib/api';

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

const setPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(
        passwordRegex,
        'Password must include uppercase, lowercase, number, and special character',
      ),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type SetPasswordValues = z.infer<typeof setPasswordSchema>;

export function SetPasswordPage() {
  const router = useRouter();
  const setupToken = tokenStorage.getSetupToken();

  const setPassword = useMutation({
    mutationFn: ({ password }: { password: string }) =>
      api.setPassword(setupToken ?? '', { password }),
  });

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SetPasswordValues>({
    resolver: zodResolver(setPasswordSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  const passwordValue = useWatch({ control, name: 'password' });

  if (!setupToken) {
    return (
      <AuthLayout>
        <div className="flex flex-col items-center space-y-4 text-center">
          <PaySplitLogo variant="dark" />
          <h1 id="auth-dialog-title" className="text-xl font-semibold text-ink">
            Setup session expired
          </h1>
          <p className="text-sm text-ink-muted">
            Please verify your email again to set your account password.
          </p>
          <Link href="/signup" className="w-full">
            <Button fullWidth>Start over</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  const onSubmit = (values: SetPasswordValues): void => {
    setPassword.mutate(
      { password: values.password },
      {
        onSuccess: ({ data }) => {
          tokenStorage.set(data.tokens);
          tokenStorage.clearSetupToken();
          router.replace('/welcome');
        },
      },
    );
  };

  return (
    <AuthLayout onClose={() => router.push('/verify-email')}>
      <div className="flex flex-col items-center text-center">
        <div className="hidden sm:block">
          <PaySplitLogo variant="dark" />
        </div>
        <h1 id="auth-dialog-title" className="mt-4 text-2xl font-semibold tracking-tight text-ink">
          Set your password
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Create a strong password to secure your PaySplit account
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
        <FormAlert error={setPassword.error} fallback="Unable to set password. Please try again." />

        <FormInput
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="Create a password"
          error={errors.password?.message}
          {...register('password')}
        />

        <PasswordRules password={passwordValue} />

        <FormInput
          label="Confirm Password"
          type="password"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <div className="border-t border-border-subtle pt-4">
          <Button type="submit" fullWidth isLoading={setPassword.isPending}>
            Confirm
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
