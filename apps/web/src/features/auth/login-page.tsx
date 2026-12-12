'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { AuthLayout } from '@/features/auth/auth-layout';
import { api, tokenStorage } from '@/lib/api';

/** Only same-app paths, so a crafted `from` can't redirect off-site. */
const safeRedirect = (from?: string | null) => (from?.startsWith('/') ? from : '/dashboard');

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = safeRedirect(searchParams.get('from'));

  const login = useMutation({
    mutationFn: (values: LoginFormValues) =>
      api.login({
        email: values.email,
        password: values.password,
        remember: values.rememberMe,
      }),
    onSuccess: (response) => {
      tokenStorage.set(response.data.tokens);
      router.push(redirectTo);
    },
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  const onSubmit = (values: LoginFormValues): void => {
    login.mutate(values);
  };

  return (
    <AuthLayout>
      <div className="flex flex-col items-center text-center">
        <div className="hidden sm:block">
          <PaySplitLogo variant="dark" />
        </div>
        <h1 id="auth-dialog-title" className="mt-4 text-2xl font-semibold tracking-tight text-ink">
          Welcome back!
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Please enter your details, to log in to your account
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-6 flex flex-1 flex-col gap-4"
        noValidate
      >
        <FormAlert error={login.error} fallback="Invalid email or password." />

        <FormInput
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="Enter your email"
          error={errors.email?.message}
          {...register('email')}
        />

        <FormInput
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="flex items-center justify-between pt-0.5">
          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-sm text-ink-label">
            <input
              type="checkbox"
              className="size-4 rounded border-border text-brand focus:ring-brand"
              {...register('rememberMe')}
            />
            <span>Remember for 30 days</span>
          </label>

          <Link
            href="/forgot-password"
            className="text-sm font-medium text-brand hover:text-brand-hover"
          >
            Forgot password
          </Link>
        </div>

        <div className="mt-auto space-y-4 border-t border-border-subtle pt-4">
          <Button type="submit" fullWidth isLoading={login.isPending}>
            Confirm
          </Button>

          <p className="text-center text-sm text-ink-muted">
            Don&apos;t have an account?{' '}
            <Link
              href="/signup"
              className="font-semibold text-brand underline underline-offset-4 hover:text-brand-hover"
            >
              Create One
            </Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}
