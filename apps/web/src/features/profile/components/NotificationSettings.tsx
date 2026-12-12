import { useEffect, useState } from 'react';

import { FormAlert } from '@/components/ui/form-alert';
import { Switch } from '@/components/ui/switch';

import { useUpdateProfileMutation } from '../profile.queries';
import { SettingsSection } from './profile-ui';

/**
 * Our PATCH /settings only stores two booleans (`email`, `inApp`), so the reference's
 * push/SMS channels and per-topic matrix collapse to the channels the API supports.
 */
const PREFERENCE_ROWS = [
  {
    key: 'email',
    title: 'Email notifications',
    description: 'Salary, split and transfer updates by email',
  },
  {
    key: 'inApp',
    title: 'In-app notifications',
    description: 'Alerts and updates inside the app',
  },
] as const;

type PreferenceKey = (typeof PREFERENCE_ROWS)[number]['key'];
type Preferences = Record<PreferenceKey, boolean>;

const toPreferences = (initial?: Record<string, boolean>): Preferences => ({
  email: initial?.email !== false,
  inApp: initial?.inApp !== false,
});

export function NotificationSettings({
  accessToken,
  initial,
}: {
  accessToken: string;
  initial?: Record<string, boolean>;
}) {
  const [preferences, setPreferences] = useState<Preferences>(() => toPreferences(initial));
  const update = useUpdateProfileMutation(accessToken);

  useEffect(() => {
    setPreferences(toPreferences(initial));
  }, [initial]);

  const toggle = (key: PreferenceKey) => (checked: boolean) => {
    const previous = preferences;
    setPreferences((current) => ({ ...current, [key]: checked }));
    update.mutate(
      { notifications: { [key]: checked } },
      { onError: () => setPreferences(previous) },
    );
  };

  return (
    <SettingsSection title="Notifications">
      <ul className="divide-y divide-surface-muted">
        {PREFERENCE_ROWS.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-4 py-3.5">
            <div className="min-w-0">
              <p className="text-base text-ink">{row.title}</p>
              <p className="text-sm text-ink-muted">{row.description}</p>
            </div>
            <Switch label={row.title} checked={preferences[row.key]} onChange={toggle(row.key)} />
          </li>
        ))}
      </ul>

      <p className="mt-2 text-sm text-ink-muted">
        Security, legal and service notices are always sent and can&apos;t be turned off.
      </p>
      <FormAlert error={update.error} fallback="Couldn't save that change." className="mt-3" />
    </SettingsSection>
  );
}
