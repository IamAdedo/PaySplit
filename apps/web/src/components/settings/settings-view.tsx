'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

export function SettingsView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [phone, setPhone] = useState('');
  const [salaryDay, setSalaryDay] = useState('');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [inAppNotifications, setInAppNotifications] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setTokens(stored);
  }, [router]);

  const accessToken = tokens?.accessToken ?? '';
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.settings(accessToken),
    enabled: accessToken !== '',
  });

  useEffect(() => {
    const data = settings.data?.data;
    if (!data) {
      return;
    }
    setPhone(data.profile.phone ?? '');
    setSalaryDay(data.expectedSalaryDay === null ? '' : String(data.expectedSalaryDay));
    setEmailNotifications(data.notifications.email !== false);
    setInAppNotifications(data.notifications.inApp !== false);
  }, [settings.data]);

  const save = useMutation({
    mutationFn: () =>
      api.updateSettings(accessToken, {
        phone,
        ...(salaryDay ? { expectedSalaryDay: Number(salaryDay) } : {}),
        notifications: { email: emailNotifications, inApp: inAppNotifications },
      }),
    onSuccess: async () => {
      setMessage('Settings saved');
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const signOut = (): void => {
    tokenStorage.clear();
    router.push('/login');
  };

  const data = settings.data?.data;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Profile &amp; Settings</h1>
        <Button variant="secondary" onClick={signOut}>
          Sign out
        </Button>
      </div>

      {message ? <p className="text-sm text-[#475467]">{message}</p> : null}
      {settings.isLoading ? <p className="text-sm text-[#475467]">Loading settings…</p> : null}
      {settings.isError ? (
        <p className="text-sm text-red-600">{(settings.error as Error).message}</p>
      ) : null}

      {data ? (
        <>
          <Card className="space-y-4">
            <h2 className="text-[18px] font-medium">Profile</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-sm">
                Email
                <Input readOnly value={data.profile.email} />
              </label>
              <label className="space-y-1 text-sm">
                Legal name
                <Input readOnly value={data.profile.legalName ?? ''} placeholder="Not verified" />
              </label>
              <label className="space-y-1 text-sm">
                Phone number
                <Input
                  aria-label="Phone number"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                KYC status
                <Input readOnly value={data.profile.kycStatus} />
              </label>
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-[18px] font-medium">Salary account</h2>
            {data.salaryAccount ? (
              <div className="text-sm text-[#475467]">
                <p>
                  Status:{' '}
                  <span className="font-medium text-[#171918]">{data.salaryAccount.status}</span>
                </p>
                <p>
                  {data.salaryAccount.accountName ?? 'Account'} ·{' '}
                  {data.salaryAccount.bankName ?? 'Bank'}
                </p>
              </div>
            ) : (
              <div className="text-sm text-[#475467]">
                <p>No salary account has been provisioned yet.</p>
                <Link href="/onboarding" className="text-[#33a7f5] hover:underline">
                  Complete onboarding to get your account number
                </Link>
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <h2 className="text-[18px] font-medium">Preferences</h2>
            <label className="block space-y-1 text-sm md:max-w-xs">
              Expected salary day
              <select
                aria-label="Expected salary day"
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                value={salaryDay}
                onChange={(event) => setSalaryDay(event.target.value)}
              >
                <option value="">Not set</option>
                {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-[#767676]">
              The expected salary date is informational only; it never triggers a split.
            </p>
            <div className="flex flex-col gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-[#33a7f5]"
                  checked={emailNotifications}
                  onChange={(event) => setEmailNotifications(event.target.checked)}
                />
                Email notifications
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-[#33a7f5]"
                  checked={inAppNotifications}
                  onChange={(event) => setInAppNotifications(event.target.checked)}
                />
                In-app notifications
              </label>
            </div>
          </Card>

          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </>
      ) : null}
    </div>
  );
}
