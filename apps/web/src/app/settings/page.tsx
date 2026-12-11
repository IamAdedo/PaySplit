import { AppShell } from '@/components/app-shell';
import { SettingsView } from '@/components/settings/settings-view';

export default function SettingsPage() {
  return (
    <AppShell active="dashboard">
      <SettingsView />
    </AppShell>
  );
}
