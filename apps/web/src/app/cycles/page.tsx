import { AppNav } from '@/components/app-nav';
import { CyclesView } from '@/components/cycles/cycles-view';

export default function CyclesPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Cycle history</h1>
        <AppNav />
      </div>
      <CyclesView />
    </main>
  );
}
