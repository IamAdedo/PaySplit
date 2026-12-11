import { AppShell } from '@/components/app-shell';
import { TransactionsView } from '@/components/transactions/transactions-view';

export default function TransactionsPage() {
  return (
    <AppShell active="transactions">
      <div className="mx-auto max-w-6xl">
        <TransactionsView />
      </div>
    </AppShell>
  );
}
