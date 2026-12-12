import { Suspense } from 'react';

import { AppShell } from '@/components/app-shell';
import { TransactionsPage } from '@/features/transactions/pages/TransactionsPage';

export default function TransactionsRoute() {
  return (
    <AppShell active="transactions">
      <div className="mx-auto max-w-6xl">
        {/* useSearchParams (the ?type= tab) needs a Suspense boundary at build time. */}
        <Suspense fallback={null}>
          <TransactionsPage />
        </Suspense>
      </div>
    </AppShell>
  );
}
