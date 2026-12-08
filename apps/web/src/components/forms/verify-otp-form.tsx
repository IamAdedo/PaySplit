'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { verifyOtpSchema } from '@paysplit/shared';
import type { VerifyOtpInput } from '@paysplit/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, tokenStorage } from '@/lib/api';

export function VerifyOtpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get('email') ?? '';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VerifyOtpInput>({
    resolver: zodResolver(verifyOtpSchema),
    defaultValues: { email, code: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const response = await api.verifyOtp(values);
      tokenStorage.set(response.data.tokens);
      router.push('/onboarding');
    } catch (error) {
      setError('root', {
        message: error instanceof Error ? error.message : 'Verification failed',
      });
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium">
          Email
        </label>
        <Input id="email" type="email" readOnly {...register('email')} />
        {errors.email ? <p className="mt-1 text-xs text-red-600">{errors.email.message}</p> : null}
      </div>
      <div>
        <label htmlFor="code" className="mb-1 block text-sm font-medium">
          6-digit code
        </label>
        <Input
          id="code"
          inputMode="numeric"
          maxLength={6}
          placeholder="123456"
          {...register('code')}
        />
        {errors.code ? <p className="mt-1 text-xs text-red-600">{errors.code.message}</p> : null}
      </div>
      {errors.root ? <p className="text-sm text-red-600">{errors.root.message}</p> : null}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Verifying…' : 'Verify code'}
      </Button>
    </form>
  );
}
