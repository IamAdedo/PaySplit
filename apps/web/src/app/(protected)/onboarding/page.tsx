import { AppShell } from '@/components/app-shell';
import { OnboardingWizard } from '@/components/onboarding/onboarding-wizard';

export default function OnboardingPage() {
  return (
    <AppShell active="dashboard">
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-4 space-y-1">
          <h1 className="text-[24px] font-medium text-[#171918]">Complete KYC</h1>
          <p className="text-[14px] text-[#475467]">Dashboard / Onboarding</p>
        </div>
        <OnboardingWizard />
      </div>
    </AppShell>
  );
}
