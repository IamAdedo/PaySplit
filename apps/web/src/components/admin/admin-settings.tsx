'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { adminTokenStorage, api } from '@/lib/api';

import { AdminTitle, LoadError, Panel } from './admin-ui';
import { useAdminToken } from './use-admin-token';

/**
 * Reference "Setting" board (apps/web/app/admin/(console)/settings). Our admin API
 * has no profile or password-change endpoint (the token only carries sub/role), so
 * the readable/editable parts here are the global kill switch and the session.
 */
export function AdminSettings() {
  const token = useAdminToken();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);

  const killSwitch = useQuery({
    queryKey: ['admin', 'kill-switch'],
    queryFn: () => api.adminKillSwitch(token),
    enabled: token !== '',
  });

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => api.adminSetKillSwitch(token, enabled),
    onSuccess: async (response) => {
      const { enabled, pausedCycles } = response.data;
      setMessage(
        `Kill switch ${enabled ? 'enabled' : 'disabled'} (${pausedCycles} cycle${
          pausedCycles === 1 ? '' : 's'
        } paused)`,
      );
      await queryClient.invalidateQueries({ queryKey: ['admin', 'kill-switch'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const signOut = (): void => {
    adminTokenStorage.clear();
    router.push('/admin/login');
  };

  const enabled = killSwitch.data?.data.enabled ?? false;

  return (
    <div className="pb-6">
      <AdminTitle
        title="Settings"
        crumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Settings' }]}
      />
      {message ? (
        <p role="status" className="mb-4 px-1 text-sm text-ink-secondary">
          {message}
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Panel title="Session">
          <div className="space-y-4 p-4">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-12 items-center justify-center rounded-full bg-brand/15 text-lg font-semibold text-brand"
              >
                A
              </span>
              <div>
                <p className="text-lg text-ink">Administrator</p>
                <p className="text-sm text-ink-muted">Admin console</p>
              </div>
            </div>
            <p className="text-sm text-ink-secondary">
              The admin token is kept in this browser only. Signing out clears it and returns to the
              sign-in screen.
            </p>
            <Button variant="secondary" fullWidth onClick={signOut}>
              Sign out
            </Button>
          </div>
        </Panel>
        <Panel title="Platform controls">
          <div className="space-y-4 p-4">
            {killSwitch.isError ? (
              <LoadError message={killSwitch.error.message} retry={() => killSwitch.refetch()} />
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-subtle bg-surface-subtle px-4 py-3">
              <div className="max-w-xl">
                <p className="text-base font-medium text-ink">Global kill switch</p>
                <p className="text-sm text-ink-secondary">
                  Pauses every non-terminal cycle immediately. Currently{' '}
                  <span className={enabled ? 'font-medium text-danger' : 'font-medium'}>
                    {enabled ? 'enabled' : 'disabled'}
                  </span>
                  .
                </p>
              </div>
              <Switch
                label="Global kill switch"
                checked={enabled}
                disabled={killSwitch.isPending || toggle.isPending}
                onChange={(next) => toggle.mutate(next)}
              />
            </div>
            <p className="text-sm text-ink-muted">
              Cycles paused by the switch can be resumed from the Cycles screen.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
