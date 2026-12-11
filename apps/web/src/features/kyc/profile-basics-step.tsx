'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { FormSelect } from '@/components/ui/form-select';

export const NIGERIA_DIAL_CODE = '+234';

interface ProfileBasicsStepProps {
  initialPhoneNumber?: string;
  onSubmit: (phoneNumber: string) => void;
  isSubmitting: boolean;
  submitError: unknown;
}

function errorMessage(error: unknown): string | null {
  if (!error) return null;
  return error instanceof Error && error.message ? error.message : 'Unable to save profile basics.';
}

/** Normalises a Nigerian mobile number to E.164: 0803… / 803… / +234803… → +234803… */
export function toNigerianPhone(value: string): string | null {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('234')) digits = digits.slice(3);
  if (digits.startsWith('0')) digits = digits.slice(1);
  return digits.length === 10 ? `${NIGERIA_DIAL_CODE}${digits}` : null;
}

export function ProfileBasicsStep({
  initialPhoneNumber = '',
  onSubmit,
  isSubmitting,
  submitError,
}: ProfileBasicsStepProps) {
  const [phoneNumber, setPhoneNumber] = useState(initialPhoneNumber.replace(/^\+234/, ''));
  const [validationError, setValidationError] = useState<string | null>(null);
  const error = validationError ?? errorMessage(submitError);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!phoneNumber.trim()) {
      setValidationError('Please enter a valid mobile phone number.');
      return;
    }
    const normalized = toNigerianPhone(phoneNumber);
    if (!normalized) {
      setValidationError('Please enter a valid 10-digit Nigerian mobile number.');
      return;
    }
    setValidationError(null);
    onSubmit(normalized);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Profile Basics</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Select your operating region and default currency for salary processing.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-strong"
        >
          {error}
        </div>
      )}

      <div className="space-y-4">
        <FormSelect
          id="kyc-country"
          label="Country"
          value="NG"
          onChange={() => undefined}
          options={[{ value: 'NG', label: 'Nigeria (NGN)', keywords: 'NG' }]}
        />

        <div className="space-y-1.5">
          <label htmlFor="kyc-phone" className="block text-sm font-medium text-ink-label">
            Mobile Phone Number
          </label>
          <div className="flex h-11 w-full overflow-hidden rounded-xl border border-border bg-surface focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15">
            <div className="flex select-none items-center gap-1 border-r border-border-subtle bg-surface-subtle px-3.5 text-sm font-medium text-ink-secondary">
              <span>{NIGERIA_DIAL_CODE}</span>
            </div>
            <input
              id="kyc-phone"
              type="tel"
              placeholder="803 456 7890"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              className="flex-1 bg-transparent px-3.5 text-[15px] text-ink outline-none placeholder:text-ink-muted"
            />
          </div>
        </div>
      </div>

      <div className="pt-4">
        <Button type="submit" fullWidth isLoading={isSubmitting}>
          Continue
        </Button>
      </div>
    </form>
  );
}
