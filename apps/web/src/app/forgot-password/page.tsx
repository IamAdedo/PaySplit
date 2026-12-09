import { AuthCard } from '@/components/auth/auth-card';
import { ForgotPasswordForm } from '@/components/forms/forgot-password-form';

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Forgot password?"
      subtitle="Enter your email and we will send you a reset code."
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
