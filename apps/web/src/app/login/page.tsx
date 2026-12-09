import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from '@/components/forms/login-form';

export default function LoginPage() {
  return (
    <AuthCard title="Welcome back!" subtitle="Please enter your details, to log in to your account">
      <LoginForm />
    </AuthCard>
  );
}
