import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkerDeps } from '../src/deps';
import { dispatchPendingNotifications } from '../src/notification-dispatcher';
import {
  buildTestDeps,
  createTestPrisma,
  resetDatabase,
  setScenario,
  startFakeProvider,
} from './worker-context';

let prisma: PrismaClient;
let fakeProvider: FastifyInstance;
let deps: WorkerDeps;

beforeAll(async () => {
  prisma = createTestPrisma();
  const started = await startFakeProvider();
  fakeProvider = started.fakeProvider;
  deps = buildTestDeps({
    prisma,
    baseUrl: started.baseUrl,
    getBalance: () => 0,
    now: () => new Date(),
  });
}, 60_000);

afterAll(async () => {
  await prisma?.$disconnect();
  await fakeProvider?.close();
});

beforeEach(async () => {
  await resetDatabase(prisma, fakeProvider);
});

async function createUser() {
  return prisma.user.create({
    data: {
      email: 'notify@example.test',
      phone: '+2348012345678',
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
}

async function queueNotification(
  userId: string,
  overrides: { template?: string; channel?: string; payload?: Record<string, string> } = {},
) {
  return prisma.notification.create({
    data: {
      userId,
      template: overrides.template ?? 'payout_reversed',
      channel: overrides.channel ?? 'email',
      payload: overrides.payload ?? { amount: '₦100.00' },
      status: 'pending',
    },
  });
}

async function deliveredMessages(): Promise<Array<{ channel: string; body: string }>> {
  const response = await fakeProvider.inject({ method: 'GET', url: '/__admin/messages' });
  return (response.json() as { data: Array<{ channel: string; body: string }> }).data;
}

describe('notification dispatcher (G1)', () => {
  it('delivers pending email notifications and marks them sent', async () => {
    const user = await createUser();
    await queueNotification(user.id);

    expect(await dispatchPendingNotifications(deps)).toEqual({ sent: 1, failed: 0 });

    const notification = await prisma.notification.findFirstOrThrow();
    expect(notification.status).toBe('sent');
    expect(notification.attempts).toBe(1);

    const messages = await deliveredMessages();
    expect(messages).toHaveLength(1);
    expect(messages[0]?.channel).toBe('email');
    expect(messages[0]?.body).toContain('₦100.00');
  });

  it('delivers pending SMS notifications', async () => {
    const user = await createUser();
    await queueNotification(user.id, { channel: 'sms', payload: { amount: '₦50.00' } });

    expect(await dispatchPendingNotifications(deps)).toEqual({ sent: 1, failed: 0 });
    const messages = await deliveredMessages();
    expect(messages[0]?.channel).toBe('sms');
  });

  it('fails SMS notifications when the user has no phone on file', async () => {
    const user = await createUser();
    await prisma.user.update({ where: { id: user.id }, data: { phone: null } });
    await queueNotification(user.id, { channel: 'sms' });

    expect(await dispatchPendingNotifications(deps)).toEqual({ sent: 0, failed: 1 });
    expect((await prisma.notification.findFirstOrThrow()).status).toBe('failed');
  });

  it('records delivery failures without throwing', async () => {
    await setScenario(fakeProvider, { email: 'failed' });
    const user = await createUser();
    await queueNotification(user.id);

    expect(await dispatchPendingNotifications(deps)).toEqual({ sent: 0, failed: 1 });
    expect((await prisma.notification.findFirstOrThrow()).status).toBe('failed');
  });

  it('ignores notifications that are not pending', async () => {
    const user = await createUser();
    const notification = await queueNotification(user.id);
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: 'sent' },
    });
    expect(await dispatchPendingNotifications(deps)).toEqual({ sent: 0, failed: 0 });
  });
});
