import { FieldEncryption, generateTotpSecret, totpCode } from '@paysplit/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { PasswordService } from '../src/modules/auth/password.service';
import { api, createTestContext, destroyTestContext, onboard, resetTestState } from './test-app';
import type { TestContext } from './test-app';

let context: TestContext;
let adminId: string;
let totpSecret: string;

async function adminLogin(): Promise<string> {
  const response = await api<{ data: { accessToken: string; role: string } }>(
    context.fastify,
    'POST',
    '/admin/auth/login',
    {
      email: 'admin@example.test',
      password: 'admin-password',
      totp: totpCode(totpSecret, Date.now()),
    },
  );
  expect(response.status).toBe(200);
  return response.body.data.accessToken;
}

async function seedCycle(status: string): Promise<string> {
  const user = await context.prisma.user.create({
    data: {
      email: 'cycle@example.test',
      phone: '+2348000000004',
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  const plan = await context.prisma.plan.create({
    data: {
      userId: user.id,
      version: 1,
      status: 'active',
      paydayDay: 25,
      windowDays: 3,
      expectedKobo: 60_000_000n,
      keepMinimumKobo: 0n,
      cancelWindowMinutes: 30,
    },
  });
  const cycle = await context.prisma.cycle.create({
    data: {
      userId: user.id,
      planId: plan.id,
      period: new Date('2026-12-01'),
      status,
      incomeKobo: 0n,
    },
  });
  return cycle.id;
}

async function seedPayout(status: string): Promise<{ payoutId: string; reference: string }> {
  const user = await context.prisma.user.create({
    data: {
      email: 'payout@example.test',
      phone: '+2348000000005',
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  const destination = await context.prisma.destination.create({
    data: {
      userId: user.id,
      kind: 'person',
      label: 'Mother',
      bankCode: '058',
      accountNumberEnc: 'enc',
      accountNumberHash: 'hash-payout',
      accountName: 'MOTHER',
    },
  });
  const plan = await context.prisma.plan.create({
    data: {
      userId: user.id,
      version: 1,
      status: 'active',
      paydayDay: 25,
      windowDays: 3,
      expectedKobo: 60_000_000n,
      keepMinimumKobo: 0n,
      cancelWindowMinutes: 30,
    },
  });
  const rule = await context.prisma.rule.create({
    data: {
      planId: plan.id,
      destinationId: destination.id,
      kind: 'fixed',
      value: 10_000n,
      priority: 1,
      onShortfall: 'reduce',
    },
  });
  const cycle = await context.prisma.cycle.create({
    data: {
      userId: user.id,
      planId: plan.id,
      period: new Date('2026-12-01'),
      status: 'paying',
      incomeKobo: 60_000_000n,
    },
  });
  const line = await context.prisma.cycleLine.create({
    data: {
      cycleId: cycle.id,
      ruleId: rule.id,
      destinationId: destination.id,
      desiredKobo: 10_000n,
      payoutKobo: 10_000n,
      feeKobo: 0n,
      status: 'full',
    },
  });
  const payout = await context.prisma.payout.create({
    data: {
      cycleId: cycle.id,
      cycleLineId: line.id,
      destinationId: destination.id,
      amountKobo: 10_000n,
      feeKobo: 0n,
      reference: `pyt_${Date.now()}`,
      status,
    },
  });
  return { payoutId: payout.id, reference: payout.reference };
}

beforeAll(async () => {
  context = await createTestContext();
}, 60_000);

afterAll(async () => {
  if (context) {
    await destroyTestContext(context);
  }
});

beforeEach(async () => {
  await resetTestState(context);
  totpSecret = generateTotpSecret();
  const passwords = context.app.get(PasswordService);
  const encryption = context.app.get(FieldEncryption);
  const admin = await context.prisma.adminUser.create({
    data: {
      email: 'admin@example.test',
      role: 'admin',
      passwordHash: await passwords.hash('admin-password'),
      mfaSecretEnc: encryption.encrypt(totpSecret),
    },
  });
  adminId = admin.id;
});

describe('admin login (S10)', () => {
  it('authenticates with password and TOTP', async () => {
    const token = await adminLogin();
    expect(token).toBeTruthy();
    expect(
      await context.prisma.auditLog.count({ where: { action: 'admin.login', actorId: adminId } }),
    ).toBe(1);
  });

  it('rejects a replayed TOTP code', async () => {
    const totp = totpCode(totpSecret, Date.now());
    const body = { email: 'admin@example.test', password: 'admin-password', totp };
    expect((await api(context.fastify, 'POST', '/admin/auth/login', body)).status).toBe(200);
    // Same code, same step: the second login must not mint another session.
    expect((await api(context.fastify, 'POST', '/admin/auth/login', body)).status).toBe(401);
  });

  it('locks the admin account after 5 failed attempts and audits them', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(
        (
          await api(context.fastify, 'POST', '/admin/auth/login', {
            email: 'admin@example.test',
            password: 'wrong-password',
            totp: totpCode(totpSecret, Date.now()),
          })
        ).status,
      ).toBe(401);
    }
    const stored = await context.prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } });
    expect(stored.lockedUntil).not.toBeNull();
    expect(await context.prisma.auditLog.count({ where: { action: 'admin.login_failed' } })).toBe(
      5,
    );

    // Even the right credentials are refused while locked, with the same
    // generic answer as a bad password.
    expect(
      (
        await api(context.fastify, 'POST', '/admin/auth/login', {
          email: 'admin@example.test',
          password: 'admin-password',
          totp: totpCode(totpSecret, Date.now()),
        })
      ).status,
    ).toBe(401);
  });

  it('rejects wrong password, wrong TOTP and unknown email', async () => {
    const attempts = [
      { email: 'admin@example.test', password: 'wrong', totp: totpCode(totpSecret, Date.now()) },
      { email: 'admin@example.test', password: 'admin-password', totp: '000000' },
      { email: 'nobody@example.test', password: 'admin-password', totp: '123456' },
    ];
    for (const body of attempts) {
      expect((await api(context.fastify, 'POST', '/admin/auth/login', body)).status).toBe(401);
    }
  });

  it('rejects admins without MFA configured', async () => {
    await context.prisma.adminUser.update({
      where: { id: adminId },
      data: { mfaSecretEnc: null },
    });
    expect(
      (
        await api(context.fastify, 'POST', '/admin/auth/login', {
          email: 'admin@example.test',
          password: 'admin-password',
          totp: '123456',
        })
      ).status,
    ).toBe(401);
  });
});

describe('admin RBAC (S10)', () => {
  it('rejects missing tokens and user tokens', async () => {
    expect((await api(context.fastify, 'GET', '/admin/users')).status).toBe(401);

    const userTokens = await onboard(context.fastify);
    expect(
      (await api(context.fastify, 'GET', '/admin/users', undefined, userTokens.accessToken)).status,
    ).toBe(403);
  });
});

describe('admin views (G2)', () => {
  it('lists users and cycles', async () => {
    const adminToken = await adminLogin();
    await onboard(context.fastify);
    await seedCycle('paying');

    const users = await api<{ data: Array<{ email: string }> }>(
      context.fastify,
      'GET',
      '/admin/users',
      undefined,
      adminToken,
    );
    expect(users.body.data.length).toBeGreaterThanOrEqual(2);

    const cycles = await api<{ data: Array<{ status: string; userEmail: string }> }>(
      context.fastify,
      'GET',
      '/admin/cycles?status=paying',
      undefined,
      adminToken,
    );
    expect(cycles.body.data).toHaveLength(1);
    expect(cycles.body.data[0]?.userEmail).toBe('cycle@example.test');

    expect(
      (await api(context.fastify, 'GET', '/admin/payouts', undefined, adminToken)).status,
    ).toBe(200);
  });
});

describe('kill switch (G3)', () => {
  it('pauses non-terminal cycles, is resumable and is audited', async () => {
    const adminToken = await adminLogin();
    const cycleId = await seedCycle('awaiting_income');

    const enabled = await api<{ data: { enabled: boolean; pausedCycles: number } }>(
      context.fastify,
      'POST',
      '/admin/kill-switch',
      { enabled: true },
      adminToken,
    );
    expect(enabled.body.data).toEqual({ enabled: true, pausedCycles: 1 });

    expect((await context.prisma.cycle.findUniqueOrThrow({ where: { id: cycleId } })).status).toBe(
      'paused_by_admin',
    );
    expect(
      (
        await api<{ data: { enabled: boolean } }>(
          context.fastify,
          'GET',
          '/admin/kill-switch',
          undefined,
          adminToken,
        )
      ).body.data.enabled,
    ).toBe(true);

    const resumed = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      `/admin/cycles/${cycleId}/resume`,
      undefined,
      adminToken,
    );
    expect(resumed.body.data.status).toBe('awaiting_income');

    expect(
      (await api(context.fastify, 'POST', '/admin/kill-switch', { enabled: false }, adminToken))
        .status,
    ).toBe(200);
    expect(
      await context.prisma.auditLog.count({ where: { action: 'admin.kill_switch_enabled' } }),
    ).toBe(1);
  });

  it('refuses to resume a cycle that is not paused', async () => {
    const adminToken = await adminLogin();
    const cycleId = await seedCycle('awaiting_income');
    expect(
      (await api(context.fastify, 'POST', `/admin/cycles/${cycleId}/resume`, undefined, adminToken))
        .status,
    ).toBe(400);
  });
});

describe('payout retry (G2)', () => {
  it('re-queues a failed payout without changing its reference', async () => {
    const adminToken = await adminLogin();
    const { payoutId, reference } = await seedPayout('failed_retryable');

    const retried = await api<{ data: { status: string; reference: string } }>(
      context.fastify,
      'POST',
      `/admin/payouts/${payoutId}/retry`,
      undefined,
      adminToken,
    );
    expect(retried.status).toBe(200);
    expect(retried.body.data.reference).toBe(reference);
    expect(retried.body.data.status).toBe('failed_retryable');
    expect(
      await context.prisma.auditLog.count({
        where: { action: 'admin.payout_retry_requested', actorId: adminId },
      }),
    ).toBe(1);
  });

  it('rejects retrying a settled payout and unknown ids', async () => {
    const adminToken = await adminLogin();
    const { payoutId } = await seedPayout('success');
    expect(
      (
        await api(
          context.fastify,
          'POST',
          `/admin/payouts/${payoutId}/retry`,
          undefined,
          adminToken,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/admin/payouts/0197c9be-0000-7000-8000-000000000000/retry',
          undefined,
          adminToken,
        )
      ).status,
    ).toBe(404);
  });
});

describe('reconciliation view (G2)', () => {
  it('lists mismatches and marks them resolved', async () => {
    const adminToken = await adminLogin();
    const mismatch = await context.prisma.auditLog.create({
      data: {
        actorType: 'system',
        action: 'reconciliation.mismatch',
        entity: 'cycle',
        entityId: '0197c9be-0000-7000-8000-000000000001',
        after: { detail: 'provider balance is not cleared: 1000' },
      },
    });

    const listed = await api<{ data: Array<{ id: string }> }>(
      context.fastify,
      'GET',
      '/admin/reconciliation',
      undefined,
      adminToken,
    );
    expect(listed.body.data.map((entry) => entry.id)).toContain(mismatch.id);

    const resolved = await api<{ data: { resolvedAuditId: string } }>(
      context.fastify,
      'POST',
      `/admin/reconciliation/${mismatch.id}/resolve`,
      undefined,
      adminToken,
    );
    expect(resolved.body.data.resolvedAuditId).toBe(mismatch.id);

    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/admin/reconciliation/0197c9be-0000-7000-8000-000000000002/resolve',
          undefined,
          adminToken,
        )
      ).status,
    ).toBe(404);
  });
});

describe('admin salary pay-ins (G2)', () => {
  it('queues a pay-in for an eligible user and lists it', async () => {
    const adminToken = await adminLogin();
    const user = await context.prisma.user.create({
      data: {
        email: 'eligible@example.test',
        phone: '+2348000000012',
        passwordHash: 'hash',
        status: 'active',
        kycStatus: 'verified',
      },
    });
    await context.prisma.salaryAccount.create({
      data: { userId: user.id, provider: 'paystack', status: 'active' },
    });

    const created = await api<{ data: { id: string; reference: string; status: string } }>(
      context.fastify,
      'POST',
      '/admin/salary-payins',
      { userId: user.id, amountKobo: 60_000_000 },
      adminToken,
    );
    expect(created.status).toBe(200);
    expect(created.body.data.status).toBe('pending');
    expect(created.body.data.reference).toMatch(/^pyin_/);

    const listed = await api<{ data: Array<{ id: string }> }>(
      context.fastify,
      'GET',
      '/admin/salary-payins',
      undefined,
      adminToken,
    );
    expect(listed.body.data.map((payin) => payin.id)).toContain(created.body.data.id);

    expect(
      await context.prisma.auditLog.count({ where: { action: 'admin.salary_payin_initiated' } }),
    ).toBe(1);
  });

  it('rejects ineligible users', async () => {
    const adminToken = await adminLogin();
    const user = await context.prisma.user.create({
      data: {
        email: 'ineligible@example.test',
        phone: '+2348000000013',
        passwordHash: 'hash',
        status: 'active',
        kycStatus: 'verified',
      },
    });

    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/admin/salary-payins',
          { userId: user.id, amountKobo: 1_000 },
          adminToken,
        )
      ).status,
    ).toBe(400);

    await context.prisma.salaryAccount.create({
      data: { userId: user.id, provider: 'paystack', status: 'active' },
    });
    await context.prisma.user.update({
      where: { id: user.id },
      data: { kycStatus: 'in_review' },
    });
    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/admin/salary-payins',
          { userId: user.id, amountKobo: 1_000 },
          adminToken,
        )
      ).status,
    ).toBe(400);

    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/admin/salary-payins',
          { userId: '0197c9be-0000-7000-8000-000000000000', amountKobo: 1_000 },
          adminToken,
        )
      ).status,
    ).toBe(404);
  });
});
