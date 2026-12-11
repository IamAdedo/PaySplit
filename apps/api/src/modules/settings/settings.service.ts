import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { SettingsUpdateInput } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';

export type SettingsView = {
  profile: {
    id: string;
    email: string;
    phone: string | null;
    legalName: string | null;
    kycStatus: string;
  };
  expectedSalaryDay: number | null;
  notifications: Prisma.JsonValue;
  salaryAccount: { status: string; accountName: string | null; bankName: string | null } | null;
};

@Injectable()
export class SettingsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<SettingsView> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const salaryAccount = await this.prisma.salaryAccount.findUnique({ where: { userId } });
    return {
      profile: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        legalName: user.legalName,
        kycStatus: user.kycStatus,
      },
      expectedSalaryDay: user.expectedSalaryDay,
      notifications: user.notificationPrefs,
      salaryAccount: salaryAccount
        ? {
            status: salaryAccount.status,
            accountName: salaryAccount.accountName,
            bankName: salaryAccount.bankName,
          }
        : null,
    };
  }

  async update(
    userId: string,
    input: SettingsUpdateInput,
  ): Promise<{
    phone: string | null;
    expectedSalaryDay: number | null;
    notifications: Prisma.JsonValue;
  }> {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });

    if (input.phone !== undefined && input.phone !== current.phone) {
      const taken = await this.prisma.user.findFirst({
        where: { phone: input.phone, id: { not: userId } },
        select: { id: true },
      });
      if (taken) {
        throw new ConflictException('phone number already in use');
      }
    }

    const currentPrefs =
      typeof current.notificationPrefs === 'object' && current.notificationPrefs !== null
        ? (current.notificationPrefs as Record<string, boolean>)
        : {};

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.phone === undefined ? {} : { phone: input.phone }),
        ...(input.expectedSalaryDay === undefined
          ? {}
          : { expectedSalaryDay: input.expectedSalaryDay }),
        ...(input.notifications === undefined
          ? {}
          : { notificationPrefs: { ...currentPrefs, ...input.notifications } }),
      },
    });

    return {
      phone: updated.phone,
      expectedSalaryDay: updated.expectedSalaryDay,
      notifications: updated.notificationPrefs,
    };
  }
}
