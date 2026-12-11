'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { AuthCard } from '@/components/auth/auth-card';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { adminTokenStorage, api } from '@/lib/api';

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const login = useMutation({
    mutationFn: () => api.adminLogin({ email, password, totp }),
    onSuccess: (response) => {
      adminTokenStorage.set(response.data.accessToken);
      router.push('/admin');
    },
    onError: (error) => setMessage(error.message),
  });

  return (
    <AuthCard title="Admin sign in" subtitle="Authorized administrators only.">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          login.mutate();
        }}
        className="space-y-4"
      >
        <Field
          id="admin-email"
          label="Admin email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Field
          id="admin-password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Field
          id="admin-totp"
          label="Authenticator code"
          inputMode="numeric"
          maxLength={6}
          placeholder="123456"
          value={totp}
          onChange={(event) => setTotp(event.target.value)}
        />
        {message ? <p className="text-sm text-red-600">{message}</p> : null}
        <Button
          type="submit"
          variant="brand"
          className="w-full"
          disabled={login.isPending || totp.length !== 6 || !email || !password}
        >
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthCard>
  );
}
