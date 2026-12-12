import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { AuthUser, SettingsSummary, SettingsUpdate } from '@/lib/api';

export const profileKeys = {
  all: ['profile'] as const,
  /** Shared with the setup checklist and the old settings screen. */
  settings: ['settings'] as const,
  /** Shared with the app shell header. */
  me: ['me'] as const,
};

export function useProfileSettingsQuery(accessToken: string) {
  return useQuery<{ data: SettingsSummary }>({
    queryKey: profileKeys.settings,
    queryFn: () => api.settings(accessToken),
    enabled: accessToken !== '',
  });
}

export function useMeQuery(accessToken: string) {
  return useQuery<{ data: AuthUser }>({
    queryKey: profileKeys.me,
    queryFn: () => api.me(accessToken),
    enabled: accessToken !== '',
  });
}

/** Our API updates phone, expected salary day and notification prefs on PATCH /settings. */
export function useUpdateProfileMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SettingsUpdate) => api.updateSettings(accessToken, body),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: profileKeys.settings }),
        queryClient.invalidateQueries({ queryKey: profileKeys.me }),
      ]),
  });
}
