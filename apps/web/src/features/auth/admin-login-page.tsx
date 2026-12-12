'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { AuthLayout } from '@/features/auth/auth-layout';
import { adminTokenStorage, api } from '@/lib/api';

const adminLoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid admin email'),
  password: z.string().min(1, 'Password is required'),
  totp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
});

type AdminLoginValues = z.infer<typeof adminLoginSchema>;

export function AdminLoginPage() {
  const router = useRouter();
  const adminLogin = useMutation({
    mutationFn: (values: AdminLoginValues) => api.adminLogin(values),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminLoginValues>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { email: '', password: '', totp: '' },
  });

  const onSubmit = (values: AdminLoginValues): void => {
    adminLogin.mutate(values, {
      onSuccess: (response) => {
        adminTokenStorage.set(response.data.accessToken);
        router.replace('/admin');
      },
    });
  };

  return (
    <AuthLayout>
      <div className="flex flex-col items-center text-center">
        <PaySplitLogo variant="dark" />
        <span className="mt-3 inline-flex items-center rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink-label">
          Admin Portal
        </span>
        <h1
          id="auth-dialog-title"
          className="mt-2.5 text-2xl font-semibold tracking-tight text-ink"
        >
          Administrator Sign in
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Sign in with your authorized PaySplit admin credentials
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
        <FormAlert error={adminLogin.error} fallback="Invalid administrator credentials." />

        <FormInput
          label="Admin Email"
          type="email"
          autoComplete="email"
          placeholder="admin@paysplit.com"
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

        <FormInput
          label="Authenticator Code"
          inputMode="numeric"
          maxLength={6}
          autoComplete="one-time-code"
          placeholder="123456"
          error={errors.totp?.message}
          {...register('totp')}
        />

        <div className="border-t border-border-subtle pt-4">
          <Button type="submit" fullWidth isLoading={adminLogin.isPending}>
            Sign in to Admin
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
