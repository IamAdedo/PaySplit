import { AuthCard } from '@/components/auth/auth-card';
import { SignupForm } from '@/components/forms/signup-form';

export default function SignupPage() {
  return (
    <AuthCard title="Create your account" subtitle="Get started with PaySplit in a few steps">
      <SignupForm />
    </AuthCard>
  );
}
