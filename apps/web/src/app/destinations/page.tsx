import { AppShell } from '@/components/app-shell';
import { DestinationsManager } from '@/components/destinations/destinations-manager';

export default function DestinationsPage() {
  return (
    <AppShell active="wallet">
      <div className="mx-auto max-w-4xl">
        <h1 className="mb-6 text-2xl font-semibold">Destinations</h1>
        <DestinationsManager />
      </div>
    </AppShell>
  );
}
