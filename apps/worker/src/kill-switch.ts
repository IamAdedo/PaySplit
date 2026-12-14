import type { WorkerDeps } from './deps';

export const KILL_SWITCH_KEY = 'kill_switch';

/**
 * Global kill switch (G3). Every money-moving worker job checks it before it
 * touches a pay-in, split or wallet movement, not just the legacy cycle flow.
 */
export async function killSwitchEnabled(deps: WorkerDeps): Promise<boolean> {
  const setting = await deps.prisma.systemSetting.findUnique({
    where: { key: KILL_SWITCH_KEY },
  });
  return setting?.value === true;
}
