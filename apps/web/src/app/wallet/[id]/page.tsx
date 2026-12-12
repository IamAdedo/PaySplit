import { AppShell } from '@/components/app-shell';
import { WalletDetailPage } from '@/features/wallets/pages/WalletDetailPage';

export default function WalletDetailRoute() {
  return (
    <AppShell active="wallet">
      <div className="mx-auto max-w-6xl">
        <WalletDetailPage />
      </div>
    </AppShell>
  );
}
