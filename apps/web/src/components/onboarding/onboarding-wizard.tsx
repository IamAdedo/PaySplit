'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

type Step = 'profile' | 'identity' | 'bank' | 'mandate';

const STEPS: Array<{ key: Step; label: string }> = [
  { key: 'profile', label: '1. Profile' },
  { key: 'identity', label: '2. Identity' },
  { key: 'bank', label: '3. Bank account' },
  { key: 'mandate', label: '4. Mandate' },
];

export function OnboardingWizard() {
  const router = useRouter();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [step, setStep] = useState<Step>('profile');

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setTokens(stored);
  }, [router]);

  const accessToken = tokens?.accessToken ?? '';

  const [identifierType, setIdentifierType] = useState<'bvn' | 'nin'>('bvn');
  const [identifier, setIdentifier] = useState('');
  const [livenessReference, setLivenessReference] = useState<string | null>(null);
  const [identityMessage, setIdentityMessage] = useState<string | null>(null);
  const verifyIdentity = useMutation({
    mutationFn: () => api.verifyKyc(accessToken, { identifierType, identifier }),
    onSuccess: (response) => {
      if (response.data.nextStep === 'liveness') {
        setLivenessReference(response.data.reference);
        setIdentityMessage('Identity verified. Complete the liveness check to continue.');
        return;
      }
      setIdentityMessage(
        `Identity verification: ${response.data.status}. Please check your details and try again.`,
      );
    },
    onError: (error) =>
      setIdentityMessage(error instanceof Error ? error.message : 'Verification failed'),
  });
  const completeLiveness = useMutation({
    mutationFn: () => api.completeLiveness(accessToken, { reference: livenessReference ?? '' }),
    onSuccess: () => {
      setIdentityMessage('Liveness approved');
      setStep('bank');
    },
    onError: (error) =>
      setIdentityMessage(error instanceof Error ? error.message : 'Liveness check failed'),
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

      {step === 'profile' ? (
        <section className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-[28px] font-medium leading-normal text-[#171918]">
              Profile Basics
            </h2>
            <p className="text-[18px] leading-[25px] text-[#475467]">
              Select your operating region and default currency for salary processing.
            </p>
          </div>
          <div className="space-y-4">
            <div className="space-y-[6px]">
              <label htmlFor="region" className="text-[14px] font-medium text-[#344054]">
                Region
              </label>
              <select
                id="region"
                className="h-[60px] w-full rounded-[12px] border border-[#d0d5dd] bg-white px-[14px] text-[16px] text-[#171918]"
                disabled
              >
                <option>Nigeria</option>
              </select>
            </div>
            <div className="space-y-[6px]">
              <label htmlFor="currency" className="text-[14px] font-medium text-[#344054]">
                Default currency
              </label>
              <select
                id="currency"
                className="h-[60px] w-full rounded-[12px] border border-[#d0d5dd] bg-white px-[14px] text-[16px] text-[#171918]"
                disabled
              >
                <option>NGN - Nigerian Naira</option>
              </select>
            </div>
          </div>
          <Button variant="brand" className="w-full" onClick={() => setStep('identity')}>
            Continue
          </Button>
        </section>
      ) : null}

      {step === 'identity' ? (
        <section className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-[28px] font-medium leading-normal text-[#171918]">
              Identity Verification
            </h2>
            <p className="text-[18px] leading-[25px] text-[#475467]">
              Verify your identity with your BVN or NIN, then complete the liveness check.
            </p>
          </div>
          <div className="space-y-4">
            <select
              aria-label="Identifier type"
              className="h-[60px] w-full rounded-[12px] border border-[#d0d5dd] bg-white px-[14px] text-[16px]"
              value={identifierType}
              onChange={(event) => setIdentifierType(event.target.value as 'bvn' | 'nin')}
            >
              <option value="bvn">BVN</option>
              <option value="nin">NIN</option>
            </select>
            <Input
              className="h-[60px] rounded-[12px] border-[#d0d5dd] text-[16px]"
              placeholder={identifierType === 'bvn' ? 'BVN (11 digits)' : 'NIN (11 digits)'}
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
            />
          </div>
          {identityMessage ? <p className="text-sm text-slate-600">{identityMessage}</p> : null}
          {livenessReference ? (
            <Button
              variant="brand"
              className="w-full"
              onClick={() => completeLiveness.mutate()}
              disabled={completeLiveness.isPending}
            >
              Complete liveness
            </Button>
          ) : (
            <Button
              variant="brand"
              className="w-full"
              onClick={() => verifyIdentity.mutate()}
              disabled={verifyIdentity.isPending || identifier.length !== 11}
            >
              Verify identity
            </Button>
          )}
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
