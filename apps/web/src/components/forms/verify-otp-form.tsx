'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { verifyOtpSchema } from '@paysplit/shared';
import type { VerifyOtpInput } from '@paysplit/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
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
          label="Verification code"
          inputMode="numeric"
          maxLength={6}
          placeholder="123456"
          error={errors.code?.message}
          {...register('code')}
        />
      </div>

      {errors.root ? <p className="text-sm text-red-600">{errors.root.message}</p> : null}

      <Button type="submit" variant="brand" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Verifying…' : 'Verify code'}
      </Button>

      <p className="text-center text-[16px] text-[#6c6c6c]">
        Wrong email?{' '}
        <Link href="/signup" className="font-semibold text-[#33a7f5] underline">
          Start over
        </Link>
      </p>
    </form>
  );
}
