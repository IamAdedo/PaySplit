import { AppShell } from '@/components/app-shell';
import { SplitRulesPage } from '@/features/split-rules/SplitRulesPage';

export default function SplitRulesRoute() {
  return (
    <AppShell active="split-rules">
      <div className="mx-auto max-w-6xl">
        <SplitRulesPage />
      </div>
    </AppShell>
  );
}
