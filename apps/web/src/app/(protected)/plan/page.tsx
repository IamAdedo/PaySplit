import { AppShell } from '@/components/app-shell';
import { PlanBuilder } from '@/components/plan/plan-builder';

export default function PlanPage() {
  return (
    <AppShell active="split-rules">
      <div className="mx-auto max-w-5xl">
        <h1 className="mb-6 text-2xl font-semibold">Split plan</h1>
        <PlanBuilder />
      </div>
    </AppShell>
  );
}
