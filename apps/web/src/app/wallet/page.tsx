import { AppShell } from '@/components/app-shell';
import { WalletHub } from '@/components/wallet/wallet-hub';

export default function WalletPage() {
  return (
    <AppShell active="wallet">
      <div className="mx-auto max-w-6xl">
        <WalletHub />
      </div>
    </AppShell>
  );
}
