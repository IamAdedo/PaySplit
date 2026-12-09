'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@paysplit/shared';
import type { LoginInput } from '@paysplit/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { api, tokenStorage } from '@/lib/api';

export function LoginForm() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const response = await api.login(values);
      tokenStorage.set(response.data.tokens);
      router.push('/dashboard');
    } catch (error) {
      setError('root', {
        message: error instanceof Error ? error.message : 'Login failed',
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
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••"
          error={errors.password?.message}
          {...register('password')}
        />
      </div>

      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-[14px] font-medium text-[#344054]">
          <input
            type="checkbox"
            className="size-4 rounded-[4px] border border-[#d0d5dd] accent-[#33a7f5]"
            {...register('remember')}
          />
          Remember for 30 days
        </label>
        <Link href="/forgot-password" className="text-[14px] font-medium text-[#33a7f5]">
          Forgot password
        </Link>
      </div>

      {errors.root ? <p className="text-sm text-red-600">{errors.root.message}</p> : null}

      <Button type="submit" variant="brand" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Logging in…' : 'Log in'}
      </Button>

      <p className="text-center text-[16px] text-[#6c6c6c]">
        Don&apos;t have an account?{' '}
        <Link href="/signup" className="font-semibold text-[#33a7f5] underline">
          Create One
        </Link>
      </p>
    </form>
  );
}
