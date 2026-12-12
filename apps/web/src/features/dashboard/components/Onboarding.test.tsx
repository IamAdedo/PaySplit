import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { OnboardingBanner, OnboardingChecklistDialog } from './Onboarding';
import type { OnboardingView } from './onboarding-view';

const view: OnboardingView = {
  percent: 40,
  signupDone: true,
  kycStatus: 'pending',
  kycDone: false,
  setupDone: false,
};

describe('OnboardingBanner', () => {
  it('opens the checklist dialog', () => {
    const onOpen = vi.fn();
    render(<OnboardingBanner onOpen={onOpen} />);

    expect(screen.getAllByText('Complete Onboarding').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Complete Onboarding/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe('OnboardingChecklistDialog', () => {
  it('shows real progress and starts the setup checklist', () => {
    const onStartSetup = vi.fn();
    render(<OnboardingChecklistDialog view={view} onClose={vi.fn()} onStartSetup={onStartSetup} />);

    expect(
      screen.getByRole('heading', { name: 'Complete your account setup' }),
    ).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.getByText('In review')).toBeInTheDocument();

    const setupStep = screen.getByText('Setup Checklist').closest('li');
    expect(setupStep).not.toBeNull();
    fireEvent.click(within(setupStep as HTMLElement).getByRole('button', { name: 'Start' }));
    expect(onStartSetup).toHaveBeenCalledTimes(1);
  });
});
