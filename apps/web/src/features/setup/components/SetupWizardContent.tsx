'use client';

import { useSetupProgressQuery } from '../setup.queries';
import { SETUP_STEPS } from './setup-steps';
import { WizardSteps } from './WizardSteps';

interface SetupWizardContentProps {
  accessToken: string;
  onComplete: () => void;
}

/** Title + loading state + steps, shared by the modal and the full-page wizard. */
export function SetupWizardContent({ accessToken, onComplete }: SetupWizardContentProps) {
  const progressQuery = useSetupProgressQuery(accessToken);

  return (
    <>
      <div className="text-center">
        <h2 id="setup-wizard-title" className="text-2xl font-semibold tracking-tight text-ink">
          Configure your Salary Partitions
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Complete {SETUP_STEPS.length} steps to activate automated payroll distribution.
        </p>
      </div>

      {progressQuery.isPending ? (
        <div className="flex h-72 items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-3 border-brand border-t-transparent" />
        </div>
      ) : (
        // A failed progress load just starts at step 1; each step reports its own errors.
        <WizardSteps
          accessToken={accessToken}
          progress={progressQuery.data}
          onComplete={onComplete}
        />
      )}
    </>
  );
}
