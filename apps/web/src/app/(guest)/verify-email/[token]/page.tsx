import { VerifyEmailLinkPage } from '@/features/auth/verify-email-link-page';

export default async function VerifyEmailLinkRoute({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <VerifyEmailLinkPage token={token} />;
}
