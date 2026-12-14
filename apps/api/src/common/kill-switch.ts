import type { PrismaService } from '../prisma.service';

export const KILL_SWITCH_KEY = 'kill_switch';

/** Reads the persisted global kill switch (G3). */
export async function killSwitchEnabled(prisma: PrismaService): Promise<boolean> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: KILL_SWITCH_KEY } });
  return setting?.value === true;
}
