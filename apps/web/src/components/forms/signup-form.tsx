'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { signupSchema } from '@paysplit/shared';
import type { SignupInput } from '@paysplit/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { api } from '@/lib/api';

export function SignupForm() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({ resolver: zodResolver(signupSchema) });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await api.signup(values);
      router.push(`/verify-otp?email=${encodeURIComponent(values.email)}`);
    } catch (error) {
      setError('root', {
        message: error instanceof Error ? error.message : 'Signup failed',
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
          autoComplete="email"
          placeholder="Enter your email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          id="phone"
          label="Phone"
          type="tel"
          autoComplete="tel"
          placeholder="+2348012345678"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 10 characters"
          error={errors.password?.message}
          {...register('password')}
        />
      </div>

      {errors.root ? <p className="text-sm text-red-600">{errors.root.message}</p> : null}

      <Button type="submit" variant="brand" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Creating account…' : 'Create account'}
      </Button>

      <p className="text-center text-[16px] text-[#6c6c6c]">
        Already have an account?{' '}
        <Link href="/login" className="font-semibold text-[#33a7f5] underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
