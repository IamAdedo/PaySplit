'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
    <AppShell active="dashboard">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <Button variant="secondary" onClick={signOut}>
            Sign out
          </Button>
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
            Manage your split rules, wallet and cycle history from the navigation above.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
