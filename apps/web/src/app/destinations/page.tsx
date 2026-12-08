import { AppNav } from '@/components/app-nav';
import { DestinationsManager } from '@/components/destinations/destinations-manager';

export default function DestinationsPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Destinations</h1>
        <AppNav />
      </div>
      <DestinationsManager />
    </main>
  );
}
