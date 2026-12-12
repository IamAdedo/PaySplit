'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { IdentityApprovedModal } from '@/features/kyc/identity-approved-modal';
import { IdentityVerificationStep } from '@/features/kyc/identity-verification-step';
import { KycStepperSidebar } from '@/features/kyc/kyc-stepper-sidebar';
import type { KycStepId } from '@/features/kyc/kyc-stepper-sidebar';
import { LivenessStep } from '@/features/kyc/liveness-step';
import { ProfileBasicsStep } from '@/features/kyc/profile-basics-step';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

const IDENTITY_FAILED = 'Identity verification failed';
const LIVENESS_FAILED = 'Liveness check failed';

function KycResultPanel({
  tone,
  title,
  description,
  details,
}: {
  tone: 'success' | 'review';
  title: string;
  description: string;
  details?: Array<[string, string | undefined]>;
}) {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <span
        className={
          tone === 'success'
            ? 'flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success'
            : 'flex h-14 w-14 items-center justify-center rounded-full bg-warning-soft text-warning'
        }
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {tone === 'success' ? (
            <path d="m5 12 5 5 9-10" />
          ) : (
            <>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </>
          )}
        </svg>
      </span>
      <h2 className="mt-4 text-xl font-semibold text-ink">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-ink-secondary">{description}</p>
      {details && details.some(([, value]) => value) && (
        <dl className="mt-6 w-full max-w-sm divide-y divide-border-subtle rounded-xl border border-border-subtle text-sm">
          {details
            .filter((row): row is [string, string] => Boolean(row[1]))
            .map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="font-medium text-ink">{value}</dd>
              </div>
            ))}
        </dl>
      )}
      <Link href="/dashboard" className="mt-6">
        <Button className="h-11 px-6 text-sm">Go to Dashboard</Button>
      </Link>
    </div>
  );
}

export function KycPage() {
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

  const [stepOverride, setStepOverride] = useState<KycStepId | null>(null);
  const [livenessReference, setLivenessReference] = useState<string | null>(null);
  const [methodLabel, setMethodLabel] = useState('BVN');
  const [identityFailure, setIdentityFailure] = useState<string | null>(null);
  const [livenessFailure, setLivenessFailure] = useState<string | null>(null);
  const [approvedModal, setApprovedModal] = useState(false);

  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.settings(accessToken),
    enabled: accessToken !== '',
  });
  const profile = settings.data?.data.profile;
  const phone = profile?.phone ?? '';
  const approved = profile?.kycStatus === 'verified';
  const inReview = profile?.kycStatus === 'in_review';

  const activeStep: KycStepId =
    stepOverride ?? (livenessReference ? 'liveness' : phone ? 'identity' : 'profile');

  const completedSteps: Record<KycStepId, boolean> = {
    profile: Boolean(phone),
    identity: Boolean(livenessReference) || approved,
    liveness: approved,
  };

  const updateProfile = useMutation({
    mutationFn: (phoneNumber: string) => api.updateSettings(accessToken, { phone: phoneNumber }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      setStepOverride('identity');
    },
  });

  const verifyIdentity = useMutation({
    mutationFn: (values: { method: 'bvn' | 'nin'; idNumber: string }) =>
      api.verifyKyc(accessToken, { identifierType: values.method, identifier: values.idNumber }),
    onSuccess: (response, values) => {
      setMethodLabel(values.method.toUpperCase());
      setIdentityFailure(null);
      if (response.data.nextStep === 'liveness') {
        setLivenessReference(response.data.reference);
        setStepOverride('liveness');
        return;
      }
      setIdentityFailure(
        `${IDENTITY_FAILED}: ${response.data.status}. Please check your details and try again.`,
      );
    },
  });

  const submitLiveness = useMutation({
    mutationFn: () => api.completeLiveness(accessToken, { reference: livenessReference ?? '' }),
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      if (response.data.kycStatus === 'verified') {
        setLivenessFailure(null);
        setApprovedModal(true);
        return;
      }
      setLivenessFailure(`${LIVENESS_FAILED}. Please try again.`);
    },
  });

  const goToStep = (step: KycStepId) => setStepOverride(step);

  const handlePrevious = () => {
    if (activeStep === 'liveness') goToStep('identity');
    else if (activeStep === 'identity') goToStep('profile');
    else router.push('/onboarding');
  };

  const handleSkip = () => {
    if (activeStep === 'profile') goToStep('identity');
    else if (activeStep === 'identity') goToStep('liveness');
    else router.push('/onboarding');
  };

  const identityError =
    verifyIdentity.error ?? (identityFailure ? new Error(identityFailure) : null);
  const livenessError =
    submitLiveness.error ?? (livenessFailure ? new Error(livenessFailure) : null);
  const isLoading = settings.isPending;

  return (
    <AppShell active="dashboard">
      <div className="space-y-6">
        {/* Page Header + Breadcrumb */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Complete KYC</h1>
          <nav aria-label="Breadcrumb" className="mt-1 flex items-center gap-2 text-xs">
            <Link href="/dashboard" className="font-medium text-brand hover:underline">
              Dashboard
            </Link>
            <span className="text-ink-faint">/</span>
            <span className="text-ink-muted">Onboarding</span>
          </nav>
        </div>

        {/* Outer Two-Column Card */}
        <div className="rounded-3xl border border-border-subtle bg-surface p-4 shadow-xs sm:p-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[290px_1fr]">
            <KycStepperSidebar
              activeStep={activeStep}
              completedSteps={completedSteps}
              onSelectStep={goToStep}
            />

            <section className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface p-5 sm:p-8">
              {/* Top Step Controls (hidden on the approved / in-review result) */}
              <div
                className={
                  approved || inReview
                    ? 'hidden'
                    : 'mb-6 flex items-center justify-between border-b border-surface-muted pb-4'
                }
              >
                <button
                  type="button"
                  onClick={handlePrevious}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:text-brand-hover"
                >
                  <span>Skip step</span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              </div>

              {/* Active Step Content */}
              <div className="mx-auto w-full max-w-xl flex-1">
                {isLoading ? (
                  <div className="flex h-64 items-center justify-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-3 border-brand border-t-transparent" />
                  </div>
                ) : settings.error ? (
                  <div className="flex h-64 flex-col items-center justify-center gap-4 text-center">
                    <FormAlert
                      error={settings.error}
                      fallback="Unable to load your KYC progress."
                    />
                    <Button
                      variant="secondary"
                      className="h-10 px-4 text-sm"
                      onClick={() => void settings.refetch()}
                    >
                      Try again
                    </Button>
                  </div>
                ) : approved ? (
                  <KycResultPanel
                    tone="success"
                    title="Identity verified"
                    description="Your KYC is approved. Your dedicated salary account and split rules are unlocked."
                    details={[
                      ['ID type', methodLabel],
                      ['Phone number', phone || undefined],
                    ]}
                  />
                ) : inReview ? (
                  <KycResultPanel
                    tone="review"
                    title="Verification in review"
                    description="We've received your details and are confirming them. We'll notify you as soon as it's done."
                    details={[['ID type', methodLabel]]}
                  />
                ) : activeStep === 'profile' ? (
                  <ProfileBasicsStep
                    initialPhoneNumber={phone}
                    isSubmitting={updateProfile.isPending}
                    submitError={updateProfile.error}
                    onSubmit={(phoneNumber) => updateProfile.mutate(phoneNumber)}
                  />
                ) : activeStep === 'identity' ? (
                  <IdentityVerificationStep
                    isSubmitting={verifyIdentity.isPending}
                    submitError={identityError}
                    onSubmit={(values) => verifyIdentity.mutate(values)}
                  />
                ) : (
                  <LivenessStep
                    isSubmitting={submitLiveness.isPending}
                    submitError={livenessError}
                    onSubmit={() => submitLiveness.mutate()}
                  />
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      <IdentityApprovedModal
        isOpen={approvedModal}
        methodLabel={methodLabel}
        onContinue={() => {
          setApprovedModal(false);
          router.push('/onboarding');
        }}
      />
    </AppShell>
  );
}
