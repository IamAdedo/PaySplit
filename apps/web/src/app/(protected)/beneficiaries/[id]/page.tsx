import { AppShell } from '@/components/app-shell';
import { BeneficiaryDetailPage } from '@/features/beneficiaries/pages/BeneficiaryDetailPage';

export default function BeneficiaryDetailRoute() {
  return (
    <AppShell active="wallet">
      <div className="mx-auto max-w-6xl">
        <BeneficiaryDetailPage />
      </div>
    </AppShell>
  );
}
