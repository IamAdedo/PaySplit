import { AppShell } from '@/components/app-shell';
import { AnalyticsView } from '@/components/analytics/analytics-view';

export default function AnalyticsPage() {
  return (
    <AppShell active="dashboard">
      <AnalyticsView />
    </AppShell>
  );
}
