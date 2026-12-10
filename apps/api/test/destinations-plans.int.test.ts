import { randomUUID } from 'node:crypto';

import { allocate } from '@paysplit/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { api, createTestContext, destroyTestContext, onboard, resetTestState } from './test-app';
import type { TestContext, Tokens } from './test-app';

const BVN = '12345678901';

let context: TestContext;

async function createDestination(
  tokens: Tokens,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; accountName: string }> {
  const response = await api<{ data: { id: string; accountName: string } }>(
    context.fastify,
    'POST',
    '/destinations',
    { kind: 'person', label: 'Mother', bankCode: '058', accountNumber: '0123456789', ...overrides },
    tokens.accessToken,
  );
  return response.body.data;
}

async function confirmDestination(tokens: Tokens, id: string): Promise<void> {
  await api(context.fastify, 'POST', `/destinations/${id}/confirm`, undefined, tokens.accessToken);
}

async function createConfirmedDestination(
  tokens: Tokens,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string }> {
  const destination = await createDestination(tokens, overrides);
  await confirmDestination(tokens, destination.id);
  return destination;
}

function planPayload(
  rules: Array<Record<string, unknown>>,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    paydayDay: 25,
    windowDays: 3,
    expectedKobo: 60_000_000,
    keepMinimumKobo: 0,
    cancelWindowMinutes: 30,
    rules,
    ...overrides,
  };
}

async function verifyKyc(tokens: Tokens): Promise<void> {
  const started = await api<{ data: { reference: string } }>(
    context.fastify,
    'POST',
    '/kyc/verify',
    { identifierType: 'bvn', identifier: BVN },
    tokens.accessToken,
  );
  expect(started.status).toBe(200);
  const liveness = await api(
    context.fastify,
    'POST',
    '/kyc/liveness',
    { reference: started.body.data.reference },
    tokens.accessToken,
  );
  expect(liveness.status).toBe(200);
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

describe('destinations (C1)', () => {
  it('creates, lists and confirms a destination', async () => {
    const tokens = await onboard(context.fastify);
    const created = await createDestination(tokens);
    expect(created.accountName).toBe('SALARIED SOLA');

    const list = await api<{ data: Array<{ id: string; confirmedAt: string | null }> }>(
      context.fastify,
      'GET',
      '/destinations',
      undefined,
      tokens.accessToken,
    );
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]?.confirmedAt).toBeNull();

    await confirmDestination(tokens, created.id);
    const confirmed = await api<{ data: Array<{ confirmedAt: string | null }> }>(
      context.fastify,
      'GET',
      '/destinations',
      undefined,
      tokens.accessToken,
    );
    expect(confirmed.body.data[0]?.confirmedAt).not.toBeNull();
  });

  it('rejects duplicate destinations', async () => {
    const tokens = await onboard(context.fastify);
    await createDestination(tokens);
    const duplicate = await api(
      context.fastify,
      'POST',
      '/destinations',
      { kind: 'person', label: 'Again', bankCode: '058', accountNumber: '0123456789' },
      tokens.accessToken,
    );
    expect(duplicate.status).toBe(409);
  });

  it('caps a user at 20 destinations', async () => {
    const tokens = await onboard(context.fastify);
    for (let index = 0; index < 20; index += 1) {
      const response = await api(
        context.fastify,
        'POST',
        '/destinations',
        {
          kind: 'person',
          label: `Person ${index}`,
          bankCode: '058',
          accountNumber: String(index).padStart(10, '0'),
        },
        tokens.accessToken,
      );
      expect(response.status).toBe(201);
    }
    const overLimit = await api(
      context.fastify,
      'POST',
      '/destinations',
      { kind: 'person', label: 'One too many', bankCode: '058', accountNumber: '9999999999' },
      tokens.accessToken,
    );
    expect(overLimit.status).toBe(400);
  });

  it('deletes unreferenced destinations but not ones used by the active plan', async () => {
    const tokens = await onboard(context.fastify);
    const spare = await createConfirmedDestination(tokens, { accountNumber: '1111111111' });
    const used = await createConfirmedDestination(tokens, { accountNumber: '2222222222' });

    expect(
      (
        await api(
          context.fastify,
          'DELETE',
          `/destinations/${spare.id}`,
          undefined,
          tokens.accessToken,
        )
      ).status,
    ).toBe(204);

    await verifyKyc(tokens);
    await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([{ destinationId: used.id, kind: 'fixed', value: 10_000_000, priority: 1 }]),
      tokens.accessToken,
    );
    await api(context.fastify, 'POST', '/plan/activate', undefined, tokens.accessToken);

    expect(
      (
        await api(
          context.fastify,
          'DELETE',
          `/destinations/${used.id}`,
          undefined,
          tokens.accessToken,
        )
      ).status,
    ).toBe(409);
  });

  it('enforces ownership and authentication', async () => {
    const tokens = await onboard(context.fastify);
    const destination = await createDestination(tokens);

    expect(
      (
        await api(context.fastify, 'POST', '/destinations', {
          kind: 'person',
          label: 'No auth',
          bankCode: '058',
          accountNumber: '0123456789',
        })
      ).status,
    ).toBe(401);

    const otherTokens = await (async () => {
      const { signup, verifyOtp } = await import('./test-app');
      await signup(context.fastify, { email: 'other@example.test', phone: '+2348099999999' });
      return verifyOtp(context.fastify, 'other@example.test');
    })();
    expect(
      (
        await api(
          context.fastify,
          'POST',
          `/destinations/${destination.id}/confirm`,
          undefined,
          otherTokens.accessToken,
        )
      ).status,
    ).toBe(404);
  });
});

describe('plans (C2-C5)', () => {
  it('creates versioned drafts and returns the active version', async () => {
    const tokens = await onboard(context.fastify);
    const destination = await createConfirmedDestination(tokens);

    const first = await api<{ data: { version: number; status: string; rules: unknown[] } }>(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([
        { destinationId: destination.id, kind: 'fixed', value: 10_000_000, priority: 1 },
      ]),
      tokens.accessToken,
    );
    expect(first.body.data.version).toBe(1);
    expect(first.body.data.status).toBe('draft');
    expect(first.body.data.rules).toHaveLength(1);

    await verifyKyc(tokens);
    await api(context.fastify, 'POST', '/plan/activate', undefined, tokens.accessToken);

    const second = await api<{ data: { version: number } }>(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([
        { destinationId: destination.id, kind: 'fixed', value: 5_000_000, priority: 1 },
      ]),
      tokens.accessToken,
    );
    expect(second.body.data.version).toBe(2);

    const current = await api<{ data: { version: number; status: string } }>(
      context.fastify,
      'GET',
      '/plan',
      undefined,
      tokens.accessToken,
    );
    expect(current.body.data.version).toBe(1);
    expect(current.body.data.status).toBe('active');

    await api(context.fastify, 'POST', '/plan/activate', undefined, tokens.accessToken);
    const versions = await context.prisma.plan.findMany({
      where: { user: { email: 'sola@example.test' } },
      orderBy: { version: 'asc' },
      select: { version: true, status: true },
    });
    expect(versions).toEqual([
      { version: 1, status: 'superseded' },
      { version: 2, status: 'active' },
    ]);
  });

  it('requires verified KYC before activation', async () => {
    const tokens = await onboard(context.fastify);
    const destination = await createConfirmedDestination(tokens);
    await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([{ destinationId: destination.id, kind: 'fixed', value: 10_000, priority: 1 }]),
      tokens.accessToken,
    );
    const response = await api(
      context.fastify,
      'POST',
      '/plan/activate',
      undefined,
      tokens.accessToken,
    );
    expect(response.status).toBe(403);
  });

  it('pauses the active plan', async () => {
    const tokens = await onboard(context.fastify);
    const destination = await createConfirmedDestination(tokens);
    await verifyKyc(tokens);
    await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([{ destinationId: destination.id, kind: 'fixed', value: 10_000, priority: 1 }]),
      tokens.accessToken,
    );
    await api(context.fastify, 'POST', '/plan/activate', undefined, tokens.accessToken);

    const paused = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      '/plan/pause',
      undefined,
      tokens.accessToken,
    );
    expect(paused.body.data.status).toBe('paused');
  });

  it('previews with the production allocation engine without mutating state', async () => {
    const tokens = await onboard(context.fastify);
    const destination = await createConfirmedDestination(tokens);
    await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([
        { destinationId: destination.id, kind: 'percent', value: 1000, priority: 1 },
        { destinationId: destination.id, kind: 'fixed', value: 20_000_000, priority: 2 },
      ]),
      tokens.accessToken,
    );

    const preview = await api<{
      data: {
        lines: Array<{ desiredKobo: number; payoutKobo: number; status: string }>;
        totalPayoutKobo: number;
        totalDebitKobo: number;
        remainderKobo: number;
      };
    }>(context.fastify, 'POST', '/plan/preview', { incomeKobo: 35_000_000 }, tokens.accessToken);

    expect(preview.status).toBe(200);
    expect(preview.body.data.lines.map((line) => line.desiredKobo)).toEqual([
      3_500_000, 20_000_000,
    ]);
    expect(preview.body.data.lines.map((line) => line.payoutKobo)).toEqual([3_500_000, 20_000_000]);
    expect(preview.body.data.totalPayoutKobo).toBe(23_500_000);
    expect(preview.body.data.totalDebitKobo).toBe(23_500_000);
    expect(preview.body.data.remainderKobo).toBe(11_500_000);

    const plans = await context.prisma.plan.count({
      where: { user: { email: 'sola@example.test' } },
    });
    expect(plans).toBe(1);
  });

  it('previews unsaved draft rules without persisting them', async () => {
    const tokens = await onboard(context.fastify);
    const destination = await createConfirmedDestination(tokens);
    const draftRules = [
      { destinationId: destination.id, kind: 'percent' as const, value: 1000, priority: 1 },
      { destinationId: destination.id, kind: 'fixed' as const, value: 20_000_000, priority: 2 },
    ];

    const preview = await api<{ data: ReturnType<typeof allocate> }>(
      context.fastify,
      'POST',
      '/plan/preview',
      { incomeKobo: 35_000_000, keepMinimumKobo: 5_000_000, rules: draftRules },
      tokens.accessToken,
    );
    expect(preview.status).toBe(200);

    const expected = allocate({
      incomeKobo: 35_000_000,
      keepMinimumKobo: 5_000_000,
      feeFor: () => 0,
      debitFeeKobo: 0,
      rules: draftRules.map((rule, index) => ({
        id: `draft-${index}`,
        kind: rule.kind,
        value: rule.value,
        priority: rule.priority,
        destinationId: rule.destinationId,
        onShortfall: 'reduce',
        createdAt: '1970-01-01T00:00:00.000Z',
      })),
    });
    expect(preview.body.data).toEqual(expected);
    expect(await context.prisma.plan.count()).toBe(0);
  });

  it('rejects invalid draft rules in preview', async () => {
    const tokens = await onboard(context.fastify);
    const destination = await createConfirmedDestination(tokens);
    const response = await api(
      context.fastify,
      'POST',
      '/plan/preview',
      {
        incomeKobo: 1_000_000,
        rules: [{ destinationId: destination.id, kind: 'percent', value: 10_001, priority: 1 }],
      },
      tokens.accessToken,
    );
    expect(response.status).toBe(400);
  });

  it('rejects invalid rule sets (C2, C3)', async () => {
    const tokens = await onboard(context.fastify);
    const destination = await createConfirmedDestination(tokens);

    const tooManyRules = await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload(
        Array.from({ length: 11 }, (_, index) => ({
          destinationId: destination.id,
          kind: 'fixed',
          value: 1,
          priority: index + 1,
        })),
      ),
      tokens.accessToken,
    );
    expect(tooManyRules.status).toBe(400);

    const duplicatePriority = await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([
        { destinationId: destination.id, kind: 'fixed', value: 1, priority: 1 },
        { destinationId: destination.id, kind: 'fixed', value: 2, priority: 1 },
      ]),
      tokens.accessToken,
    );
    expect(duplicatePriority.status).toBe(400);

    const percentTooLarge = await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([{ destinationId: destination.id, kind: 'percent', value: 10_001, priority: 1 }]),
      tokens.accessToken,
    );
    expect(percentTooLarge.status).toBe(400);

    const exceedsExpected = await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([
        { destinationId: destination.id, kind: 'fixed', value: 60_000_001, priority: 1 },
      ]),
      tokens.accessToken,
    );
    expect(exceedsExpected.status).toBe(400);

    const unconfirmed = await createDestination(tokens, { accountNumber: '3333333333' });
    const unconfirmedRule = await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([{ destinationId: unconfirmed.id, kind: 'fixed', value: 1, priority: 1 }]),
      tokens.accessToken,
    );
    expect(unconfirmedRule.status).toBe(400);

    const unknownDestination = await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([{ destinationId: 'missing', kind: 'fixed', value: 1, priority: 1 }]),
      tokens.accessToken,
    );
    expect(unknownDestination.status).toBe(400);

    const nonexistentDestination = await api(
      context.fastify,
      'PUT',
      '/plan',
      planPayload([{ destinationId: randomUUID(), kind: 'fixed', value: 1, priority: 1 }]),
      tokens.accessToken,
    );
    expect(nonexistentDestination.status).toBe(404);
  });

  it('returns 404 when previewing without a plan and requires auth', async () => {
    const tokens = await onboard(context.fastify);
    expect(
      (await api(context.fastify, 'POST', '/plan/preview', { incomeKobo: 1 }, tokens.accessToken))
        .status,
    ).toBe(404);
    expect((await api(context.fastify, 'GET', '/plan')).status).toBe(401);
    expect((await api(context.fastify, 'POST', '/plan/activate')).status).toBe(401);
  });
});
