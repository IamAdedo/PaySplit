export interface OnboardingView {
  percent: number;
  signupDone: boolean;
  kycStatus: string;
  kycDone: boolean;
  setupDone: boolean;
}

/**
 * Our API has no onboarding payload, so the view is derived from the KYC status
 * and the setup checklist (see setup.queries.ts). The ring weights the three
 * checklist rows equally, with the setup row itself scored by completed steps.
 */
export interface OnboardingSource {
  kycStatus?: string;
  signupDone?: boolean;
  completedSetupSteps?: number;
  totalSetupSteps?: number;
  setupDone?: boolean;
}

const KYC_APPROVED = /^(approved|verified)$/i;

export function toOnboardingView(source: OnboardingSource = {}): OnboardingView {
  const kycStatus = source.kycStatus ?? 'not_started';
  const signupDone = source.signupDone ?? true;
  const kycDone = KYC_APPROVED.test(kycStatus);
  const total = source.totalSetupSteps && source.totalSetupSteps > 0 ? source.totalSetupSteps : 4;
  const completed = Math.min(total, Math.max(0, source.completedSetupSteps ?? 0));
  const setupDone = source.setupDone ?? completed >= total;
  const setupFraction = setupDone ? 1 : completed / total;
  const percent = Math.round(
    (((signupDone ? 1 : 0) + (kycDone ? 1 : 0) + setupFraction) / 3) * 100,
  );
  return { percent, signupDone, kycStatus, kycDone, setupDone };
}

export const isOnboardingComplete = (view: OnboardingView) => view.kycDone && view.setupDone;
