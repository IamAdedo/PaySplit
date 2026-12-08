'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppNav } from '@/components/app-nav';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

export default function DashboardPage() {
  const router = useRouter();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setTokens(stored);
  }, [router]);

  const accessToken = tokens?.accessToken ?? '';
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(accessToken),
    enabled: accessToken !== '',
  });
  const plan = useQuery({
    queryKey: ['plan'],
    queryFn: () => api.plan(accessToken),
    enabled: accessToken !== '',
    retry: false,
  });

  const signOut = (): void => {
    tokenStorage.clear();
    router.push('/login');
  };

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <div className="flex items-center gap-4">
          <AppNav />
          <Button variant="secondary" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
      <Card>
        <h2 className="text-sm font-medium text-slate-500">Account</h2>
        <p className="mt-1">{me.data?.data.email ?? 'Loading…'}</p>
        <p className="text-sm text-slate-600">KYC: {me.data?.data.kycStatus ?? '…'}</p>
      </Card>
      <Card>
        <h2 className="text-sm font-medium text-slate-500">Plan</h2>
        {plan.data ? (
          <p className="mt-1">
            Version {plan.data.data.version} · {plan.data.data.status}
          </p>
        ) : (
          <p className="mt-1 text-slate-600">No active plan yet.</p>
        )}
      </Card>
      <Card>
        <h2 className="text-sm font-medium text-slate-500">Next steps</h2>
        <p className="mt-1 text-sm text-slate-600">
          Rules builder, cycle history and CSV export arrive in T3.2–T3.3.
        </p>
      </Card>
    </main>
  );
}
