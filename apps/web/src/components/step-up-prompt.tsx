'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, tokenStorage } from '@/lib/api';

/**
 * Prompts for a fresh OTP (step-up verification) before retrying a sensitive
 * action such as adding a destination or saving a plan (PRD S8).
 */
export function StepUpPrompt({
  accessToken,
  onVerified,
  onCancel,
}: {
  accessToken: string;
  onVerified: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const requestCode = useMutation({
    mutationFn: () => api.requestStepUp(accessToken),
    onSuccess: () => setMessage('We sent a code to your email and phone.'),
    onError: (error) => setMessage(error.message),
  });
  const verifyCode = useMutation({
    mutationFn: () => api.verifyStepUp(accessToken, { code }),
    onSuccess: (response) => {
      tokenStorage.setStepUp(response.data.stepUpToken);
      onVerified();
    },
    onError: (error) => setMessage(error.message),
  });

  return (
    <div className="mt-3 space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
      <p className="font-medium">Confirm this action</p>
      <p className="text-slate-600">
        For your security, confirm with a one-time code before this change.
      </p>
      {message ? <p className="text-slate-700">{message}</p> : null}
      <div className="flex gap-2">
        {requestCode.isSuccess ? (
          <>
            <Input
              aria-label="Step-up code"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
            <Button
              onClick={() => verifyCode.mutate()}
              disabled={verifyCode.isPending || code.length !== 6}
            >
              {verifyCode.isPending ? 'Verifying…' : 'Verify'}
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            onClick={() => requestCode.mutate()}
            disabled={requestCode.isPending}
          >
            {requestCode.isPending ? 'Sending…' : 'Send code'}
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
