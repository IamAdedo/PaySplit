import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  api,
  CREDENTIALS,
  createTestContext,
  destroyTestContext,
  onboard,
  resetTestState,
  signup,
  verifyOtp,
} from './test-app';
import type { TestContext, Tokens } from './test-app';

const ADDRESS = { line1: '1 Main St', city: 'Lagos', state: 'Lagos', country: 'NG' };

let context: TestContext;

async function setScenario(payload: Record<string, unknown>): Promise<void> {
  await context.fakeProvider.inject({
    method: 'POST',
    url: '/__admin/scenario',
    payload,
  });
}

async function linkBank(tokens: Tokens): Promise<string> {
  const created = await api<{ data: { id: string } }>(
    context.fastify,
    'POST',
    '/bank-links',
    { bankCode: '058', accountNumber: '0123456789' },
    tokens.accessToken,
  );
  const id = created.body.data.id;
  await api(context.fastify, 'POST', `/bank-links/${id}/confirm`, undefined, tokens.accessToken);
  return id;
}

async function createMandate(tokens: Tokens): Promise<{ mandateId: string; reference: string }> {
  const response = await api<{ data: { mandateId: string; reference: string } }>(
    context.fastify,
    'POST',
    '/mandates',
    { address: ADDRESS },
    tokens.accessToken,
  );
  return response.body.data;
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
});

describe('bank linking (B1)', () => {
  it('lists only direct-debit banks without authentication', async () => {
    const response = await api<{ data: Array<{ code: string }> }>(context.fastify, 'GET', '/banks');
    expect(response.status).toBe(200);
    expect(response.body.data.map((bank) => bank.code).sort()).toEqual(['044', '058']);
  });

  it('resolves the account name and stores the account number encrypted', async () => {
    const tokens = await onboard(context.fastify);
    const response = await api<{
      data: { id: string; accountName: string; requiresConfirmation: boolean };
    }>(
      context.fastify,
      'POST',
      '/bank-links',
      { bankCode: '058', accountNumber: '0123456789' },
      tokens.accessToken,
    );
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      accountName: 'SALARIED SOLA',
      requiresConfirmation: true,
    });

    const link = await context.prisma.bankLink.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(link.status).toBe('pending_confirmation');
    expect(link.accountNumberEnc).not.toContain('0123456789');
    expect(link.accountNumberEnc.startsWith('v1:')).toBe(true);
  });

  it('blocks unsupported banks and malformed account numbers', async () => {
    const tokens = await onboard(context.fastify);
    const unsupported = await api(
      context.fastify,
      'POST',
      '/bank-links',
      { bankCode: '999', accountNumber: '0123456789' },
      tokens.accessToken,
    );
    expect(unsupported.status).toBe(400);

    const malformed = await api(
      context.fastify,
      'POST',
      '/bank-links',
      { bankCode: '058', accountNumber: '123' },
      tokens.accessToken,
    );
    expect(malformed.status).toBe(400);
  });

  it('confirms the link, keeping one active link, and enforces ownership', async () => {
    const ownerTokens = await onboard(context.fastify);
    const firstLink = await linkBank(ownerTokens);

    const otherTokens = await (async () => {
      await signup(context.fastify, { email: 'other@example.test', phone: '+2348099999999' });
      return verifyOtp(context.fastify, 'other@example.test');
    })();

    const notOwner = await api(
      context.fastify,
      'POST',
      `/bank-links/${firstLink}/confirm`,
      undefined,
      otherTokens.accessToken,
    );
    expect(notOwner.status).toBe(404);

    const created = await api<{ data: { id: string } }>(
      context.fastify,
      'POST',
      '/bank-links',
      { bankCode: '044', accountNumber: '9876543210' },
      ownerTokens.accessToken,
    );
    const confirmed = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      `/bank-links/${created.body.data.id}/confirm`,
      undefined,
      ownerTokens.accessToken,
    );
    expect(confirmed.body.data.status).toBe('active');

    const previous = await context.prisma.bankLink.findUniqueOrThrow({
      where: { id: firstLink },
    });
    expect(previous.status).toBe('inactive');
  });

  it('requires authentication', async () => {
    const response = await api(context.fastify, 'POST', '/bank-links', {
      bankCode: '058',
      accountNumber: '0123456789',
    });
    expect(response.status).toBe(401);
  });
});

describe('mandates (B2, B3)', () => {
  it('requires an active bank link', async () => {
    const tokens = await onboard(context.fastify);
    const response = await api(
      context.fastify,
      'POST',
      '/mandates',
      { address: ADDRESS },
      tokens.accessToken,
    );
    expect(response.status).toBe(400);
  });

  it('initializes a mandate and stores the provider reference encrypted', async () => {
    const tokens = await onboard(context.fastify);
    await linkBank(tokens);
    const created = await createMandate(tokens);
    expect(created.reference).toContain('mdt_');

    const mandate = await context.prisma.mandate.findUniqueOrThrow({
      where: { id: created.mandateId },
    });
    expect(mandate.status).toBe('pending_authorization');
    expect(mandate.authorizationCodeEnc).not.toContain(created.reference);
  });

  it('returns 404 when the user has no mandate', async () => {
    const tokens = await onboard(context.fastify);
    expect(
      (await api(context.fastify, 'GET', '/mandates/current', undefined, tokens.accessToken))
        .status,
    ).toBe(404);
  });

  it('mirrors the provider status and enforces the 6-hour first-debit delay', async () => {
    const tokens = await onboard(context.fastify);
    await linkBank(tokens);
    await createMandate(tokens);

    await setScenario({ mandate: { status: 'authorized' } });
    const authorized = await api<{
      data: { status: string; firstDebitAfter: string; canDebit: boolean };
    }>(context.fastify, 'GET', '/mandates/current', undefined, tokens.accessToken);
    expect(authorized.body.data.status).toBe('authorized');
    expect(authorized.body.data.canDebit).toBe(false);
    const firstDebitAfter = new Date(authorized.body.data.firstDebitAfter).getTime();
    expect(firstDebitAfter).toBeGreaterThan(Date.now() + 5.5 * 60 * 60 * 1000);
    expect(firstDebitAfter).toBeLessThanOrEqual(Date.now() + 6 * 60 * 60 * 1000);

    await setScenario({ mandate: { status: 'active' } });
    const active = await api<{ data: { status: string; canDebit: boolean } }>(
      context.fastify,
      'GET',
      '/mandates/current',
      undefined,
      tokens.accessToken,
    );
    expect(active.body.data.status).toBe('active');
    expect(active.body.data.canDebit).toBe(false);

    await context.prisma.mandate.updateMany({
      data: { firstDebitAfter: new Date(Date.now() - 1000) },
    });
    const ready = await api<{ data: { canDebit: boolean } }>(
      context.fastify,
      'GET',
      '/mandates/current',
      undefined,
      tokens.accessToken,
    );
    expect(ready.body.data.canDebit).toBe(true);

    await setScenario({ mandate: { status: 'failed' } });
    const failed = await api<{ data: { status: string } }>(
      context.fastify,
      'GET',
      '/mandates/current',
      undefined,
      tokens.accessToken,
    );
    expect(failed.body.data.status).toBe('failed');
  });
});

describe('mandate revocation (B4)', () => {
  it('revokes the mandate, cancels non-terminal cycles and notifies the user', async () => {
    const tokens = await onboard(context.fastify);
    await linkBank(tokens);
    await createMandate(tokens);
    await setScenario({ mandate: { status: 'active' } });
    await api(context.fastify, 'GET', '/mandates/current', undefined, tokens.accessToken);

    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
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
    const cycle = (status: string, period: string) =>
      context.prisma.cycle.create({
        data: {
          userId: user.id,
          planId: plan.id,
          period: new Date(period),
          status,
          incomeKobo: 60_000_000n,
        },
      });
    await cycle('awaiting_income', '2026-12-01');
    await cycle('planned', '2027-01-01');
    await cycle('completed', '2027-02-01');

    const response = await api<{ data: { status: string } }>(
      context.fastify,
      'DELETE',
      '/mandates/current',
      undefined,
      tokens.accessToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('revoked');

    const mandate = await context.prisma.mandate.findFirstOrThrow({
      where: { bankLink: { userId: user.id } },
    });
    expect(mandate.status).toBe('revoked');

    const statuses = await context.prisma.cycle.findMany({
      where: { userId: user.id },
      orderBy: { period: 'asc' },
      select: { status: true },
    });
    expect(statuses.map((row) => row.status)).toEqual(['canceled', 'canceled', 'completed']);

    expect(
      await context.prisma.notification.count({
        where: { userId: user.id, template: 'mandate_revoked' },
      }),
    ).toBe(1);
  });

  it('requires authentication', async () => {
    expect((await api(context.fastify, 'DELETE', '/mandates/current')).status).toBe(401);
  });
});
