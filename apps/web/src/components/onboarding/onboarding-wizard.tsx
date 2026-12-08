'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

type Step = 'identity' | 'bank' | 'mandate';

const STEPS: Array<{ key: Step; label: string }> = [
  { key: 'identity', label: '1. Identity' },
  { key: 'bank', label: '2. Bank account' },
  { key: 'mandate', label: '3. Mandate' },
];

export function OnboardingWizard() {
  const router = useRouter();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [step, setStep] = useState<Step>('identity');

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setTokens(stored);
  }, [router]);

  const accessToken = tokens?.accessToken ?? '';

  const [bvn, setBvn] = useState('');
  const [nin, setNin] = useState('');
  const [identityMessage, setIdentityMessage] = useState<string | null>(null);
  const verifyIdentity = useMutation({
    mutationFn: () => api.verifyKyc(accessToken, { bvn, nin }),
    onSuccess: (response) => {
      setIdentityMessage(`Identity verified for ${response.data.legalName ?? 'you'}`);
      setStep('bank');
    },
    onError: (error) =>
      setIdentityMessage(error instanceof Error ? error.message : 'Verification failed'),
  });

  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [resolved, setResolved] = useState<{ id: string; accountName: string } | null>(null);
  const [bankMessage, setBankMessage] = useState<string | null>(null);
  const banks = useQuery({
    queryKey: ['banks'],
    queryFn: () => api.banks(),
    enabled: step === 'bank',
  });
  const resolveAccount = useMutation({
    mutationFn: () => api.createBankLink(accessToken, { bankCode, accountNumber }),
    onSuccess: (response) => {
      setResolved(response.data);
      setBankMessage(null);
    },
    onError: (error) =>
      setBankMessage(error instanceof Error ? error.message : 'Could not resolve account'),
  });
  const confirmAccount = useMutation({
    mutationFn: () => api.confirmBankLink(accessToken, resolved?.id ?? ''),
    onSuccess: () => setStep('mandate'),
    onError: (error) =>
      setBankMessage(error instanceof Error ? error.message : 'Could not confirm account'),
  });

  const [address, setAddress] = useState({ line1: '', city: '', state: '', country: 'NG' });
  const [mandateUrl, setMandateUrl] = useState<string | null>(null);
  const [mandateMessage, setMandateMessage] = useState<string | null>(null);
  const createMandate = useMutation({
    mutationFn: () => api.createMandate(accessToken, { address }),
    onSuccess: (response) => {
      setMandateUrl(response.data.authorizationUrl);
      setMandateMessage(null);
    },
    onError: (error) =>
      setMandateMessage(error instanceof Error ? error.message : 'Could not start mandate'),
  });
  const checkMandate = useMutation({
    mutationFn: () => api.currentMandate(accessToken),
    onSuccess: (response) => {
      if (response.data.status === 'active') {
        router.push('/dashboard');
        return;
      }
      setMandateMessage(
        `Mandate status: ${response.data.status}. Authorize it with your bank, then check again.`,
      );
    },
    onError: (error) =>
      setMandateMessage(error instanceof Error ? error.message : 'Could not check mandate'),
  });

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap gap-3 text-sm">
        {STEPS.map((item) => (
          <li
            key={item.key}
            className={item.key === step ? 'font-semibold text-slate-900' : 'text-slate-500'}
          >
            {item.label}
          </li>
        ))}
      </ol>

      {step === 'identity' ? (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Verify your identity</h2>
          <Input
            placeholder="BVN (11 digits)"
            value={bvn}
            onChange={(event) => setBvn(event.target.value)}
          />
          <Input
            placeholder="NIN (11 digits)"
            value={nin}
            onChange={(event) => setNin(event.target.value)}
          />
          {identityMessage ? <p className="text-sm text-slate-600">{identityMessage}</p> : null}
          <Button onClick={() => verifyIdentity.mutate()} disabled={verifyIdentity.isPending}>
            Verify identity
          </Button>
        </section>
      ) : null}

      {step === 'bank' ? (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Link your salary account</h2>
          <select
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            value={bankCode}
            onChange={(event) => setBankCode(event.target.value)}
          >
            <option value="">Select your bank</option>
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
              <p className="text-slate-600">Confirm this is your account.</p>
            </div>
          ) : null}
          {bankMessage ? <p className="text-sm text-red-600">{bankMessage}</p> : null}
          {resolved ? (
            <Button onClick={() => confirmAccount.mutate()} disabled={confirmAccount.isPending}>
              Confirm account
            </Button>
          ) : (
            <Button
              onClick={() => resolveAccount.mutate()}
              disabled={resolveAccount.isPending || !bankCode || accountNumber.length !== 10}
            >
              Resolve account
            </Button>
          )}
        </section>
      ) : null}

      {step === 'mandate' ? (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Authorize your direct debit</h2>
          <Input
            placeholder="Address line"
            value={address.line1}
            onChange={(event) => setAddress({ ...address, line1: event.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              placeholder="City"
              value={address.city}
              onChange={(event) => setAddress({ ...address, city: event.target.value })}
            />
            <Input
              placeholder="State"
              value={address.state}
              onChange={(event) => setAddress({ ...address, state: event.target.value })}
            />
          </div>
          {mandateUrl ? (
            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
              <p>Complete the authorization with your bank:</p>
              <a className="break-all underline" href={mandateUrl} target="_blank" rel="noreferrer">
                {mandateUrl}
              </a>
              <Button
                variant="secondary"
                onClick={() => checkMandate.mutate()}
                disabled={checkMandate.isPending}
              >
                I have authorized it
              </Button>
            </div>
          ) : (
            <Button
              onClick={() => createMandate.mutate()}
              disabled={
                createMandate.isPending || !address.line1 || !address.city || !address.state
              }
            >
              Start authorization
            </Button>
          )}
          {mandateMessage ? <p className="text-sm text-slate-600">{mandateMessage}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
