import { AppShell } from '@/components/app-shell';
import { CyclesView } from '@/components/cycles/cycles-view';

export default function CyclesPage() {
  return (
    <AppShell active="transactions">
      <div className="mx-auto max-w-4xl">
        <h1 className="mb-6 text-2xl font-semibold">Cycle history</h1>
        <CyclesView />
      </div>
    </AppShell>
  );
}
