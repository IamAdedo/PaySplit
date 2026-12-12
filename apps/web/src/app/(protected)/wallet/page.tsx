import { AppShell } from '@/components/app-shell';
import { DestinationsPage } from '@/features/destinations/destinations-page';

export default function WalletPage() {
  return (
    <AppShell active="wallet">
      <div className="mx-auto max-w-6xl">
        <DestinationsPage initialTab="wallets" />
      </div>
    </AppShell>
  );
}
