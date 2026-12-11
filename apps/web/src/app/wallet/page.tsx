import { AppShell } from '@/components/app-shell';
import { Card } from '@/components/ui/card';

export default function WalletPage() {
  return (
    <AppShell active="wallet">
      <div className="mx-auto max-w-4xl space-y-4">
        <h1 className="text-2xl font-semibold">My Wallet</h1>
        <Card>
          <p className="text-sm text-slate-600">
            The Wallet screen is being aligned to the Figma design. Wallet balances, target progress
            and linked split rules will appear here.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
