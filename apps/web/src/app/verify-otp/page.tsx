import { Suspense } from 'react';

import { AuthCard } from '@/components/auth/auth-card';
import { VerifyOtpForm } from '@/components/forms/verify-otp-form';

export default function VerifyOtpPage() {
  return (
    <AuthCard
      title="Verify your account"
      subtitle="Enter the 6-digit code we sent to your email and phone."
    >
      <Suspense fallback={<p className="text-sm text-slate-600">Loading…</p>}>
        <VerifyOtpForm />
      </Suspense>
    </AuthCard>
  );
}
