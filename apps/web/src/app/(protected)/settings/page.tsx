import { redirect } from 'next/navigation';

/** The reference routes /app/settings to the profile screen; keep old links working. */
export default function SettingsPage() {
  redirect('/profile');
}
