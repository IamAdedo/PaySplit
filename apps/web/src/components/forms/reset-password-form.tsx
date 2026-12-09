'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordSchema } from '@paysplit/shared';
import type { ResetPasswordInput } from '@paysplit/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { api } from '@/lib/api';

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get('email') ?? '';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { email, code: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await api.resetPassword(values);
      router.push('/login');
    } catch (error) {
      setError('root', {
        message: error instanceof Error ? error.message : 'Could not reset the password',
      });
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-4">
        <Field
          id="email"
          label="Email"
          type="email"
          readOnly
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          id="code"
          label="Reset code"
          inputMode="numeric"
          maxLength={6}
          placeholder="123456"
          error={errors.code?.message}
          {...register('code')}
        />
        <Field
          id="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 10 characters"
          error={errors.password?.message}
          {...register('password')}
        />
      </div>
      {errors.root ? <p className="text-sm text-red-600">{errors.root.message}</p> : null}
      <Button type="submit" variant="brand" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Resetting…' : 'Reset password'}
      </Button>
    </form>
  );
}
