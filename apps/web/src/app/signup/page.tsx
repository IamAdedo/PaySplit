import { SignupForm } from '@/components/forms/signup-form';
import { Card } from '@/components/ui/card';

export default function SignupPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">PaySplit</h1>
        <p className="mt-2 text-sm text-slate-600">
          Pay yourself and your people first, automatically.
        </p>
      </div>
      <Card>
        <h2 className="mb-6 text-xl font-semibold">Create your account</h2>
        <SignupForm />
      </Card>
    </main>
  );
}
