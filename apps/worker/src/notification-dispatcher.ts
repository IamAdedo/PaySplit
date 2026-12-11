import { renderNotification } from '@paysplit/shared';
import type { NotificationChannel, NotificationData, NotificationTemplate } from '@paysplit/shared';

import type { WorkerDeps } from './deps';

/**
 * Delivers queued notification rows (G1). Failures are recorded on the row
 * and never propagate, so a notification outage cannot stall money movement.
 */
export async function dispatchPendingNotifications(
  deps: WorkerDeps,
): Promise<{ sent: number; failed: number }> {
  const pending = await deps.prisma.notification.findMany({
    where: { status: 'pending' },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });

  let sent = 0;
  let failed = 0;

  for (const notification of pending) {
    const user = await deps.prisma.user.findUnique({ where: { id: notification.userId } });
    if (!user) {
      await deps.prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'failed', attempts: { increment: 1 } },
      });
      failed += 1;
      continue;
    }

    try {
      const data = (notification.payload ?? {}) as NotificationData;
      const rendered = renderNotification(
        notification.template as NotificationTemplate,
        notification.channel as NotificationChannel,
        data,
      );
      if (notification.channel === 'sms') {
        if (!user.phone) {
          throw new Error('no phone number on file');
        }
        await deps.sms.send({ to: user.phone, message: rendered.body });
      } else {
        await deps.email.send({
          to: user.email,
          subject: rendered.subject ?? '',
          html: rendered.body,
          text: rendered.body,
        });
      }
      await deps.prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'sent', attempts: { increment: 1 } },
      });
      sent += 1;
    } catch {
      await deps.prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'failed', attempts: { increment: 1 } },
      });
      failed += 1;
    }
  }

  return { sent, failed };
}
