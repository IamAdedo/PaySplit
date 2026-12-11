'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

type Step = 'profile' | 'identity' | 'bank' | 'mandate';

const KYC_STAGES = [
  { key: 'profile', label: 'Profile Basics' },
  { key: 'identity', label: 'Identity Verification' },
  { key: 'liveness', label: 'Biometrics Liveness' },
] as const;

type StageState = 'active' | 'complete' | 'upcoming';

function CheckIcon({ filled, className = '' }: { filled: boolean; className?: string }) {
  return filled ? (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path
        d="m8 12 2.5 2.5L16 9"
        stroke="#fff"
        strokeWidth="1.8"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="m8.5 12 2.2 2.2L15.5 9.5"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StepCard({
  title,
  supporting,
  children,
  footer,
}: {
  title: string;
  supporting: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex min-h-[690px] w-full flex-col justify-between gap-10 rounded-[20px] border border-[#e4e4e4] bg-white p-6 md:p-[70px]">
      <div className="flex w-full flex-col gap-[43px]">
        <div className="flex flex-col gap-[4px]">
          <h2 className="text-[28px] font-medium leading-normal text-[#171918]">{title}</h2>
          <p className="text-[18px] leading-[25px] text-[#475467]">{supporting}</p>
        </div>
        {children}
      </div>
      {footer}
    </div>
  );
}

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
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(accessToken),
    enabled: accessToken !== '',
  });

  // KYC has its own stepper (/kyc); once it is approved, continue with the bank steps.
  useEffect(() => {
    if (me.data?.data.kycStatus === 'verified') {
      setStep((current) => (current === 'profile' ? 'bank' : current));
    }
  }, [me.data]);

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

  const stageStates: StageState[] =
    step === 'profile'
      ? ['active', 'upcoming', 'upcoming']
      : step === 'identity'
        ? livenessReference
          ? ['complete', 'complete', 'active']
          : ['complete', 'active', 'upcoming']
        : ['complete', 'complete', 'complete'];

  const previousStep = (): void => {
    if (step === 'identity') setStep('profile');
    if (step === 'bank' && !livenessReference) setStep('identity');
    if (step === 'mandate') setStep('bank');
  };

  return (
    <div className="flex flex-col items-start gap-[16px] lg:flex-row">
      <aside className="flex w-full flex-col gap-[50px] rounded-[20px] bg-gradient-to-b from-[#eaf6ff] to-[#eaf6ff00] p-[10px] lg:h-[752px] lg:w-[492px]">
        <div className="flex h-[160px] items-center justify-center">
          <BrandMark className="size-[120px] text-[#33a7f5] opacity-80" />
        </div>

        <div className="flex w-full flex-col items-center gap-[24px] px-[40px]">
          {KYC_STAGES.map((stage, index) => {
            const state = stageStates[index];
            const tone =
              state === 'active'
                ? 'text-[#33a7f5] font-medium'
                : state === 'complete'
                  ? 'text-black'
                  : index === 1
                    ? 'opacity-50 text-black'
                    : 'opacity-40 text-black';
            return (
              <div
                key={stage.key}
                className={`flex w-full flex-col items-center justify-center gap-[8px] ${tone}`}
              >
                <CheckIcon filled={state !== 'upcoming'} className="size-[27px]" />
                <p className="truncate text-[20px]">{stage.label}</p>
              </div>
            );
          })}
        </div>

        <p className="w-full text-center text-[16px] text-[#171918]">
          We&apos;ll use this number for verification and messages about your account.
        </p>
      </aside>

      <section className="flex w-full min-w-0 flex-1 flex-col gap-[16px] rounded-[24px] border border-[#e4e4e4] bg-[#f9f9f9] p-[8px]">
        <div className="flex w-full items-center justify-between px-[20px] pt-[12px]">
          <button
            type="button"
            onClick={previousStep}
            disabled={step === 'profile'}
            className="flex items-center gap-[6px] text-[16px] text-[#121212] disabled:opacity-50"
          >
            <span aria-hidden="true">←</span> Previous
          </button>
          {step === 'profile' ? (
            <button
              type="button"
              onClick={() => setStep('identity')}
              className="flex items-center gap-[6px] text-[16px] text-[#33a7f5]"
            >
              Skip step <span aria-hidden="true">→</span>
            </button>
          ) : (
            <span />
          )}
        </div>

        {step === 'profile' ? (
          <StepCard
            title="Profile Basics"
            supporting="Select your operating region and default currency for salary processing."
            footer={
              <Button variant="brand" className="w-full" onClick={() => setStep('identity')}>
                Continue
              </Button>
            }
          >
            <div className="flex w-full flex-col gap-[16px]">
              <div className="flex flex-col gap-[6px]">
                <label htmlFor="country" className="text-[14px] font-medium text-[#344054]">
                  Country
                </label>
                <div className="flex h-[60px] w-full items-center gap-[8px] rounded-[12px] border border-[#d0d5dd] bg-white px-[14px] shadow-[0px_1px_2px_0px_#1018280d]">
                  <span className="flex-1 text-[16px] text-[#667085]">Nigeria</span>
                  <span className="text-[#667085]" aria-hidden="true">
                    ▾
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-[6px]">
                <label htmlFor="phone" className="text-[14px] font-medium text-[#344054]">
                  Mobile Phone Number
                </label>
                <div className="flex h-[60px] w-full items-center overflow-hidden rounded-[12px] border border-[#d0d5dd] bg-white shadow-[0px_1px_2px_0px_#1018280d]">
                  <span className="flex h-full items-center border-r border-[#d0d5dd] px-[12px] text-[16px] text-[#667085]">
                    +234
                  </span>
                  <input
                    id="phone"
                    readOnly
                    value={me.data?.data.phone ?? ''}
                    className="flex-1 px-[12px] text-[16px] text-[#667085] outline-none"
                    placeholder="803 456 7890"
                  />
                </div>
              </div>
            </div>
          </StepCard>
        ) : null}

        {step === 'identity' ? (
          <StepCard
            title="Identity Verification"
            supporting="Verify your identity with your BVN or NIN, then complete the biometrics liveness check."
            footer={
              livenessReference ? (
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
              )
            }
          >
            <div className="flex w-full flex-col gap-[16px]">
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
              {identityMessage ? (
                <p className="text-[14px] text-[#475467]">{identityMessage}</p>
              ) : null}
            </div>
          </StepCard>
        ) : null}

        {step === 'bank' ? (
          <StepCard
            title="Link your salary account"
            supporting="We use your salary account to receive income and execute your split rules."
            footer={
              resolved ? (
                <Button
                  variant="brand"
                  className="w-full"
                  onClick={() => confirmAccount.mutate()}
                  disabled={confirmAccount.isPending}
                >
                  Confirm account
                </Button>
              ) : (
                <Button
                  variant="brand"
                  className="w-full"
                  onClick={() => resolveAccount.mutate()}
                  disabled={resolveAccount.isPending || !bankCode || accountNumber.length !== 10}
                >
                  Resolve account
                </Button>
              )
            }
          >
            <div className="flex w-full flex-col gap-[16px]">
              <select
                aria-label="Bank"
                className="h-[60px] w-full rounded-[12px] border border-[#d0d5dd] bg-white px-[14px] text-[16px]"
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
                className="h-[60px] rounded-[12px] border-[#d0d5dd] text-[16px]"
                placeholder="Account number (10 digits)"
                value={accountNumber}
                onChange={(event) => setAccountNumber(event.target.value)}
              />
              {resolved ? (
                <div className="rounded-[12px] border border-[#e4e4e4] bg-[#f9f9f9] p-3 text-sm">
                  <p className="font-medium">{resolved.accountName}</p>
                  <p className="text-[#475467]">Confirm this is your account.</p>
                </div>
              ) : null}
              {bankMessage ? <p className="text-sm text-red-600">{bankMessage}</p> : null}
            </div>
          </StepCard>
        ) : null}

        {step === 'mandate' ? (
          <StepCard
            title="Authorize your direct debit"
            supporting="Authorize PaySplit to debit only the total your split rules allocate."
            footer={
              mandateUrl ? (
                <Button
                  variant="brand"
                  className="w-full"
                  onClick={() => checkMandate.mutate()}
                  disabled={checkMandate.isPending}
                >
                  I have authorized it
                </Button>
              ) : (
                <Button
                  variant="brand"
                  className="w-full"
                  onClick={() => createMandate.mutate()}
                  disabled={
                    createMandate.isPending || !address.line1 || !address.city || !address.state
                  }
                >
                  Start authorization
                </Button>
              )
            }
          >
            <div className="flex w-full flex-col gap-[16px]">
              <Input
                className="h-[60px] rounded-[12px] border-[#d0d5dd] text-[16px]"
                placeholder="Address line"
                value={address.line1}
                onChange={(event) => setAddress({ ...address, line1: event.target.value })}
              />
              <div className="grid grid-cols-2 gap-[16px]">
                <Input
                  className="h-[60px] rounded-[12px] border-[#d0d5dd] text-[16px]"
                  placeholder="City"
                  value={address.city}
                  onChange={(event) => setAddress({ ...address, city: event.target.value })}
                />
                <Input
                  className="h-[60px] rounded-[12px] border-[#d0d5dd] text-[16px]"
                  placeholder="State"
                  value={address.state}
                  onChange={(event) => setAddress({ ...address, state: event.target.value })}
                />
              </div>
              {mandateUrl ? (
                <div className="space-y-2 rounded-[12px] border border-[#e4e4e4] bg-[#f9f9f9] p-3 text-sm">
                  <p>Complete the authorization with your bank:</p>
                  <a
                    className="break-all underline"
                    href={mandateUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {mandateUrl}
                  </a>
                </div>
              ) : null}
              {mandateMessage ? <p className="text-sm text-[#475467]">{mandateMessage}</p> : null}
            </div>
          </StepCard>
        ) : null}
      </section>
    </div>
  );
}
