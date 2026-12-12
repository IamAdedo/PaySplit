import { AppShell } from '@/components/app-shell';
import { DestinationsPage } from '@/features/destinations/destinations-page';

export default async function DestinationsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const tab = params.tab === 'beneficiaries' ? 'beneficiaries' : 'wallets';
  return (
    <AppShell active="wallet">
      <div className="mx-auto max-w-6xl">
        <DestinationsPage initialTab={tab} />
      </div>
    </AppShell>
  );
}
