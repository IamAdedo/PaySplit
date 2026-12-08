import { OnboardingWizard } from '@/components/onboarding/onboarding-wizard';
import { Card } from '@/components/ui/card';

export default function OnboardingPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Set up PaySplit</h1>
      <p className="mt-1 mb-6 text-sm text-slate-600">
        Verify your identity, link your salary account and authorize your direct debit mandate.
      </p>
      <Card>
        <OnboardingWizard />
      </Card>
    </main>
  );
}
