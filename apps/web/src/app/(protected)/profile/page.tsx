import { AppShell } from '@/components/app-shell';
import { ProfilePage } from '@/features/profile/pages/ProfilePage';

export default function ProfileRoute() {
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl">
        <ProfilePage />
      </div>
    </AppShell>
  );
}
