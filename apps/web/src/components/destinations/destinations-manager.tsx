'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StepUpPrompt } from '@/components/step-up-prompt';
import { api, ApiError, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

export function DestinationsManager() {
  const router = useRouter();
  const queryClient = useQueryClient();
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
  const destinations = useQuery({
    queryKey: ['destinations'],
    queryFn: () => api.destinations(accessToken),
    enabled: accessToken !== '',
  });
  const banks = useQuery({
    queryKey: ['banks'],
    queryFn: () => api.banks(),
    enabled: accessToken !== '',
  });

  const [kind, setKind] = useState<'person' | 'savings'>('person');
  const [label, setLabel] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [resolved, setResolved] = useState<{ id: string; accountName: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const handleError = (error: Error, retry: () => void): void => {
    if (error instanceof ApiError && error.status === 403) {
      setMessage(null);
      setPendingAction(() => retry);
      return;
    }
    setMessage(error.message);
  };

  const resolveAccount = useMutation({
    mutationFn: () => api.createDestination(accessToken, { kind, label, bankCode, accountNumber }),
    onSuccess: (response) => {
      setResolved(response.data);
      setMessage(null);
    },
    onError: (error) => handleError(error, () => resolveAccount.mutate()),
  });

  const confirmAccount = useMutation({
    mutationFn: () => api.confirmDestination(accessToken, resolved?.id ?? ''),
    onSuccess: async () => {
      setResolved(null);
      setLabel('');
      setAccountNumber('');
      setMessage('Destination confirmed');
      await queryClient.invalidateQueries({ queryKey: ['destinations'] });
    },
    onError: (error) => handleError(error, () => confirmAccount.mutate()),
  });

  const removeDestination = useMutation({
    mutationFn: (id: string) => api.deleteDestination(accessToken, id),
    onSuccess: async () => {
      setMessage('Destination deleted');
      await queryClient.invalidateQueries({ queryKey: ['destinations'] });
    },
    onError: (error, id) => handleError(error, () => removeDestination.mutate(id)),
  });

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card className="space-y-3">
        <h2 className="text-lg font-medium">Add a destination</h2>
        <select
          className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
          value={kind}
          onChange={(event) => setKind(event.target.value as 'person' | 'savings')}
          aria-label="Destination type"
        >
          <option value="person">Person</option>
          <option value="savings">Savings account</option>
        </select>
        <Input
          placeholder="Label (e.g. Mother)"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <select
          className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
          value={bankCode}
          onChange={(event) => setBankCode(event.target.value)}
          aria-label="Bank"
        >
          <option value="">Select bank</option>
          {(banks.data?.data ?? []).map((bank) => (
            <option key={bank.code} value={bank.code}>
              {bank.name}
            </option>
          ))}
        </select>
        <Input
          placeholder="Account number (10 digits)"
          value={accountNumber}
          onChange={(event) => setAccountNumber(event.target.value)}
        />
        {resolved ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
            <p className="font-medium">{resolved.accountName}</p>
            <p className="text-slate-600">Confirm this is the right account.</p>
          </div>
        ) : null}
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
        {pendingAction ? (
          <StepUpPrompt
            accessToken={accessToken}
            onVerified={() => {
              const action = pendingAction;
              setPendingAction(null);
              action();
            }}
            onCancel={() => setPendingAction(null)}
          />
        ) : null}
        {resolved ? (
          <Button onClick={() => confirmAccount.mutate()} disabled={confirmAccount.isPending}>
            Confirm destination
          </Button>
        ) : (
          <Button
            onClick={() => resolveAccount.mutate()}
            disabled={
              resolveAccount.isPending || !label || !bankCode || accountNumber.length !== 10
            }
          >
            Resolve account
          </Button>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-medium">Your destinations</h2>
        {destinations.data?.data.length === 0 ? (
          <p className="text-sm text-slate-600">No destinations yet.</p>
        ) : null}
        <ul className="space-y-2">
          {(destinations.data?.data ?? []).map((destination) => (
            <li
              key={destination.id}
              className="flex items-center justify-between rounded-md border border-slate-200 p-3 text-sm"
            >
              <div>
                <p className="font-medium">{destination.label}</p>
                <p className="text-slate-600">
                  {destination.accountName} · {destination.kind}
                </p>
                {destination.confirmedAt === null ? (
                  <p className="text-xs text-amber-600">Unconfirmed</p>
                ) : null}
              </div>
              <Button
                variant="ghost"
                onClick={() => removeDestination.mutate(destination.id)}
                disabled={removeDestination.isPending}
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
