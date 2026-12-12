'use client';

import { useState } from 'react';

import { getCompletedSetupSteps } from '../setup.queries';
import type { SetupProgress } from '../setup.types';
import { IncomeStep } from './IncomeStep';
import { RecipientStep } from './RecipientStep';
import { RuleStep } from './RuleStep';
import { SETUP_STEPS } from './setup-steps';
import { SetupStepper } from './SetupStepper';
import { WalletStep } from './WalletStep';

interface WizardStepsProps {
  accessToken: string;
  progress?: SetupProgress;
  onComplete: () => void;
}

export function WizardSteps({ accessToken, progress, onComplete }: WizardStepsProps) {
  const [completed] = useState(() => getCompletedSetupSteps(progress));
  const [activeIndex, setActiveIndex] = useState(() => {
    const firstOpen = SETUP_STEPS.findIndex((step) => !completed.has(step.id));
    return firstOpen === -1 ? 0 : firstOpen;
  });
  const [createdWalletId, setCreatedWalletId] = useState<string>();
  const [createdBeneficiaryId, setCreatedBeneficiaryId] = useState<string>();

  const next = () => setActiveIndex((i) => Math.min(i + 1, SETUP_STEPS.length - 1));
  const back = () => setActiveIndex((i) => Math.max(i - 1, 0));
  const canSelect = (index: number) => {
    const step = SETUP_STEPS[index];
    return index < activeIndex || (step ? completed.has(step.id) : false);
  };

  return (
    <>
      <div className="mb-6 mt-6">
        <SetupStepper activeIndex={activeIndex} canSelect={canSelect} onSelect={setActiveIndex} />
      </div>

      {activeIndex === 0 && <IncomeStep accessToken={accessToken} onNext={next} onSkip={next} />}
      {activeIndex === 1 && (
        <WalletStep
          accessToken={accessToken}
          onBack={back}
          onNext={(wallet) => {
            if (wallet) setCreatedWalletId(wallet.id);
            next();
          }}
        />
      )}
      {activeIndex === 2 && (
        <RecipientStep
          accessToken={accessToken}
          onBack={back}
          onNext={(beneficiary) => {
            if (beneficiary) setCreatedBeneficiaryId(beneficiary.id);
            next();
          }}
        />
      )}
      {activeIndex === 3 && (
        <RuleStep
          accessToken={accessToken}
          preferredWalletId={createdWalletId}
          preferredBeneficiaryId={createdBeneficiaryId}
          onComplete={onComplete}
        />
      )}
    </>
  );
}
