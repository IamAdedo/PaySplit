'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { AuthLayout } from '@/features/auth/auth-layout';
import { api, tokenStorage } from '@/lib/api';

const signupSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  email: z.string().trim().email('Please enter a valid email address'),
});

type SignupFormValues = z.infer<typeof signupSchema>;

export function SignupPage() {
  const router = useRouter();
  const signup = useMutation({ mutationFn: api.signup });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
    },
  });

  const onSubmit = (values: SignupFormValues): void => {
    signup.mutate(values, {
      onSuccess: () => {
        tokenStorage.setPendingSignup({ email: values.email, firstName: values.firstName });
        router.push('/verify-email');
      },
    });
  };

  return (
    <AuthLayout>
      <div className="flex flex-col items-center text-center">
        <div className="hidden sm:block">
          <PaySplitLogo variant="dark" />
        </div>
        <h1 id="auth-dialog-title" className="mt-4 text-2xl font-semibold tracking-tight text-ink">
          Create an account
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">Enter your email to create account</p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-6 flex flex-1 flex-col gap-4"
        noValidate
      >
        <FormAlert error={signup.error} fallback="Unable to create account." />

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormInput
            label="First Name"
            autoComplete="given-name"
            placeholder="Enter first name"
            error={errors.firstName?.message}
            {...register('firstName')}
          />

          <FormInput
            label="Last Name"
            autoComplete="family-name"
            placeholder="Enter last name"
            error={errors.lastName?.message}
            {...register('lastName')}
          />
        </div>

        <FormInput
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="Enter your email address"
          error={errors.email?.message}
          {...register('email')}
        />

        <div className="mt-auto space-y-4 border-t border-border-subtle pt-4">
          <Button type="submit" fullWidth isLoading={signup.isPending}>
            Confirm
          </Button>

          <p className="text-center text-sm text-ink-muted">
            Already have an account?{' '}
            <Link
              href="/login"
              className="font-semibold text-brand underline underline-offset-4 hover:text-brand-hover"
            >
              Sign in
            </Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}
