import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { IdentityApprovedModal } from './identity-approved-modal';
import { IdentityVerificationStep } from './identity-verification-step';
import { KycStepperSidebar } from './kyc-stepper-sidebar';
import { LivenessStep } from './liveness-step';
import { ProfileBasicsStep, toNigerianPhone } from './profile-basics-step';

describe('KycStepperSidebar', () => {
  it('marks the active and completed steps and lets the user navigate', () => {
    const onSelectStep = vi.fn();
    render(
      <KycStepperSidebar
        activeStep="identity"
        completedSteps={{ profile: true, identity: false, liveness: false }}
        onSelectStep={onSelectStep}
      />,
    );

    expect(screen.getByText('Profile Basics')).toBeInTheDocument();
    expect(screen.getByText('Identity Verification')).toBeInTheDocument();
    expect(screen.getByText('Biometrics Liveness')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Biometrics Liveness/ }));
    expect(onSelectStep).toHaveBeenCalledWith('liveness');
  });
});

describe('ProfileBasicsStep', () => {
  it('normalises Nigerian numbers to E.164', () => {
    expect(toNigerianPhone('0803 123 4567')).toBe('+2348031234567');
    expect(toNigerianPhone('8031234567')).toBe('+2348031234567');
    expect(toNigerianPhone('+2348031234567')).toBe('+2348031234567');
    expect(toNigerianPhone('12345')).toBeNull();
  });

  it('validates the phone number before submitting', () => {
    const onSubmit = vi.fn();
    render(<ProfileBasicsStep onSubmit={onSubmit} isSubmitting={false} submitError={null} />);

    fireEvent.change(screen.getByLabelText('Mobile Phone Number'), { target: { value: '123' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Continue' }).closest('form')!);

    expect(screen.getByRole('alert')).toHaveTextContent('valid 10-digit Nigerian');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the normalised number', () => {
    const onSubmit = vi.fn();
    render(<ProfileBasicsStep onSubmit={onSubmit} isSubmitting={false} submitError={null} />);

    fireEvent.change(screen.getByLabelText('Mobile Phone Number'), {
      target: { value: '08031234567' },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Continue' }).closest('form')!);

    expect(onSubmit).toHaveBeenCalledWith('+2348031234567');
  });
});

describe('IdentityVerificationStep', () => {
  it('requires 11 digits and submits the chosen method', () => {
    const onSubmit = vi.fn();
    render(
      <IdentityVerificationStep onSubmit={onSubmit} isSubmitting={false} submitError={null} />,
    );

    fireEvent.change(screen.getByLabelText('BVN'), { target: { value: '123' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Verify BVN' }).closest('form')!);
    expect(screen.getByRole('alert')).toHaveTextContent('11-digit BVN');
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('BVN'), { target: { value: '12345678901' } });
    fireEvent.click(screen.getByRole('button', { name: 'National ID (NIN)' }));
    fireEvent.submit(screen.getByRole('button', { name: 'Verify NIN' }).closest('form')!);
    expect(onSubmit).toHaveBeenCalledWith({ method: 'nin', idNumber: '12345678901' });
  });

  it('shows the server error', () => {
    render(
      <IdentityVerificationStep
        onSubmit={vi.fn()}
        isSubmitting={false}
        submitError={new Error('Identity not found')}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Identity not found');
  });
});

describe('LivenessStep', () => {
  it('continues the check when no camera is available', () => {
    const onSubmit = vi.fn();
    render(<LivenessStep onSubmit={onSubmit} isSubmitting={false} submitError={null} />);

    fireEvent.click(screen.getByRole('button', { name: 'Take shot' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('IdentityApprovedModal', () => {
  it('renders only when open and continues the journey', () => {
    const onContinue = vi.fn();
    const { container, rerender } = render(
      <IdentityApprovedModal isOpen={false} onContinue={onContinue} />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<IdentityApprovedModal isOpen methodLabel="BVN" onContinue={onContinue} />);
    expect(screen.getByRole('heading', { name: 'Identity Approved' })).toBeInTheDocument();
    expect(screen.getByText(/Your BVN and liveness check/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Setup Checklist' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
