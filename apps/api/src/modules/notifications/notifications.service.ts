import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { EmailProvider, SmsProvider } from '@paysplit/providers';
import { renderEmail, renderNotification } from '@paysplit/shared';
import type { NotificationChannel, NotificationData, NotificationTemplate } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';
import { OTP_TTL_MS } from '../auth/auth.constants';
import { EMAIL_PROVIDER, SMS_PROVIDER } from '../providers/providers.module';

export type NotifyInput = {
  userId: string;
  template: NotificationTemplate;
  channels?: NotificationChannel[];
  data?: NotificationData;
};

/**
 * Persists and delivers notifications (G1). Delivery failures are recorded on
 * the notification row and never thrown to the caller, so money movement is
 * never blocked by a notification outage.
 */
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
  ) {}

  async notify(input: NotifyInput): Promise<void> {
    const channels = input.channels ?? ['email'];
    const payloadData = input.data ?? {};
    const user = await this.prisma.user.findUnique({ where: { id: input.userId } });
    if (!user) {
      return;
    }
    const data = {
      name: user.firstName ?? undefined,
      minutes: Math.round(OTP_TTL_MS / 60_000),
      ...payloadData,
    };

    for (const channel of channels) {
      // Phone is collected during profile setup, so SMS is skipped until it exists.
      if (channel === 'sms' && !user.phone) {
        continue;
      }
      const notification = await this.prisma.notification.create({
        data: {
          userId: user.id,
          channel,
          template: input.template,
          payload: payloadData as Prisma.InputJsonValue,
          status: 'pending',
        },
      });

      try {
        const result =
          channel === 'sms' && user.phone
            ? await this.sms.send({
                to: user.phone,
                message: renderNotification(input.template, channel, data).body,
              })
            : await this.email.send({ to: user.email, ...renderEmail(input.template, data) });
        await this.prisma.notification.update({
          where: { id: notification.id },
          data: {
            status: result.status === 'sent' ? 'sent' : 'failed',
            attempts: { increment: 1 },
          },
        });
      } catch {
        await this.prisma.notification.update({
          where: { id: notification.id },
          data: { status: 'failed', attempts: { increment: 1 } },
        });
      }
    }
  }
}
