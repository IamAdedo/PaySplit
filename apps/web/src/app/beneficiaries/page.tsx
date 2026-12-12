import { AppShell } from '@/components/app-shell';
import { DestinationsPage } from '@/features/destinations/destinations-page';

export default function BeneficiariesPage() {
  return (
    <AppShell active="wallet">
      <div className="mx-auto max-w-6xl">
        <DestinationsPage initialTab="beneficiaries" />
      </div>
    </AppShell>
  );
}
