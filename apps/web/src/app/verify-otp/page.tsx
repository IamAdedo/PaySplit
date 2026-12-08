import { Suspense } from 'react';

import { VerifyOtpForm } from '@/components/forms/verify-otp-form';
import { Card } from '@/components/ui/card';

export default function VerifyOtpPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <Card>
        <h2 className="mb-2 text-xl font-semibold">Verify your account</h2>
        <p className="mb-6 text-sm text-slate-600">
          Enter the 6-digit code we sent to your email and phone.
        </p>
        <Suspense fallback={<p className="text-sm text-slate-600">Loading…</p>}>
          <VerifyOtpForm />
        </Suspense>
      </Card>
    </main>
  );
}
