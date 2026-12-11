'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type NigeriaIdMethod = 'bvn' | 'nin';

interface IdentityVerificationStepProps {
  onSubmit: (values: { method: NigeriaIdMethod; idNumber: string }) => void;
  isSubmitting: boolean;
  submitError: unknown;
}

function errorMessage(error: unknown): string | null {
  if (!error) return null;
  return error instanceof Error && error.message ? error.message : 'Unable to verify identity.';
}

export function IdentityVerificationStep({
  onSubmit,
  isSubmitting,
  submitError,
}: IdentityVerificationStepProps) {
  const [method, setMethod] = useState<NigeriaIdMethod>('bvn');
  const [idNumber, setIdNumber] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const error = validationError ?? errorMessage(submitError);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    const digits = idNumber.replace(/\D/g, '');
    if (digits.length !== 11) {
      setValidationError(`Please enter a valid 11-digit ${method.toUpperCase()}.`);
      return;
    }
    onSubmit({ method, idNumber: digits });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Identity Verification</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Provide government identification credentials to verify your identity.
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

      {/* Nigeria is the only supported region (product rule). */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-start justify-between rounded-xl border border-ink bg-surface p-3.5 text-left ring-1 ring-ink">
          <div>
            <p className="text-sm font-medium text-ink">Nigeria Identity</p>
            <p className="mt-0.5 text-xs text-ink-muted">BVN + NIN</p>
          </div>
          <span className="mt-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-ink">
            <span className="h-2 w-2 rounded-full bg-ink" />
          </span>
        </div>
      </div>

      <div className="space-y-3.5">
        <p className="text-sm font-medium text-ink-label">
          Select Identity Verification Method <span className="text-danger">*</span>
        </p>

        <div className="inline-flex rounded-xl bg-surface-muted p-1">
          <button
            type="button"
            onClick={() => {
              setMethod('bvn');
              setValidationError(null);
            }}
            className={cn(
              'rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
              method === 'bvn' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink',
            )}
          >
            Bank Verification Number (BVN)
          </button>
          <button
            type="button"
            onClick={() => {
              setMethod('nin');
              setValidationError(null);
            }}
            className={cn(
              'rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
              method === 'nin' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink',
            )}
          >
            National ID (NIN)
          </button>
        </div>

        <input
          type="text"
          inputMode="numeric"
          maxLength={11}
          aria-label={method === 'bvn' ? 'BVN' : 'NIN'}
          placeholder={method === 'bvn' ? 'e.g., 22234918239' : 'Enter 11-digit NIN'}
          value={idNumber}
          onChange={(event) => setIdNumber(event.target.value.replace(/\D/g, '').slice(0, 11))}
          className="h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-brand focus:ring-3 focus:ring-brand/15"
        />

        <p className="text-xs leading-relaxed text-ink-muted">
          {method === 'bvn'
            ? 'Dial *565*0# on your registered mobile number to check BVN. '
            : 'Dial *346# on your registered mobile number to check NIN. '}
          Your identifier is strictly encrypted and transmitted via secure TLS to the approved
          verification provider. It is never logged in plaintext.
        </p>

        <div className="pt-2">
          <Button type="submit" fullWidth isLoading={isSubmitting}>
            {method === 'bvn' ? 'Verify BVN' : 'Verify NIN'}
          </Button>
        </div>
      </div>
    </form>
  );
}
