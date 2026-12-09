import { Suspense } from 'react';

import { AuthCard } from '@/components/auth/auth-card';
import { ResetPasswordForm } from '@/components/forms/reset-password-form';

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Reset password" subtitle="Enter the code we sent and choose a new password.">
      <Suspense fallback={<p className="text-sm text-slate-600">Loading…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}
