import { Inject, Injectable } from '@nestjs/common';
import { CYCLE_TERMINAL_STATES } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';

export const KILL_SWITCH_KEY = 'kill_switch';

/**
 * Global kill switch (G3): a persisted flag that pauses every non-terminal
 * cycle. The API flips it; the worker refuses to advance cycles while it is on.
 */
@Injectable()
export class KillSwitchService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getState(): Promise<{ enabled: boolean }> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: KILL_SWITCH_KEY },
    });
    return { enabled: setting?.value === true };
  }

  async setEnabled(
    enabled: boolean,
    adminId: string,
  ): Promise<{ enabled: boolean; pausedCycles: number }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.systemSetting.upsert({
        where: { key: KILL_SWITCH_KEY },
        update: { value: enabled },
        create: { key: KILL_SWITCH_KEY, value: enabled },
      });

      let pausedCycles = 0;
      if (enabled) {
        const paused = await tx.cycle.updateMany({
          where: { status: { notIn: [...CYCLE_TERMINAL_STATES, 'paused_by_admin'] } },
          data: { status: 'paused_by_admin' },
        });
        pausedCycles = paused.count;
      }

      await tx.auditLog.create({
        data: {
          actorType: 'admin',
          actorId: adminId,
          action: enabled ? 'admin.kill_switch_enabled' : 'admin.kill_switch_disabled',
          entity: 'system',
          after: { enabled, pausedCycles },
        },
      });
      return { enabled, pausedCycles };
    });
  }
}
