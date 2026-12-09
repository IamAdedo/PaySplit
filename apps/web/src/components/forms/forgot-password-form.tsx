'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema } from '@paysplit/shared';
import type { ForgotPasswordInput } from '@paysplit/shared';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { api } from '@/lib/api';

export function ForgotPasswordForm() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await api.forgotPassword(values);
      router.push(`/reset-password?email=${encodeURIComponent(values.email)}`);
    } catch (error) {
      setError('root', {
        message: error instanceof Error ? error.message : 'Could not send the reset code',
      });
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Field
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="Enter your email"
        error={errors.email?.message}
        {...register('email')}
      />
      {errors.root ? <p className="text-sm text-red-600">{errors.root.message}</p> : null}
      <Button type="submit" variant="brand" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Sending…' : 'Send reset code'}
      </Button>
    </form>
  );
}
