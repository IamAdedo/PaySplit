import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { api, createTestContext, destroyTestContext, onboard, resetTestState } from './test-app';
import type { TestContext, Tokens } from './test-app';

let context: TestContext;

async function createWallet(
  tokens: Tokens,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; balanceKobo: number; targetProgressBps: number | null }> {
  const response = await api<{
    data: { id: string; balanceKobo: number; targetProgressBps: number | null };
  }>(
    context.fastify,
    'POST',
    '/wallets',
    { name: 'Rent', category: 'rent', ...overrides },
    tokens.accessToken,
  );
  return response.body.data;
}

async function createBeneficiary(
  tokens: Tokens,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; maskedAccountNumber: string }> {
  const response = await api<{ data: { id: string; maskedAccountNumber: string } }>(
    context.fastify,
    'POST',
    '/beneficiaries',
    {
      name: 'Mother',
      category: 'family',
      bankCode: '058',
      accountNumber: '0123456789',
      ...overrides,
    },
    tokens.accessToken,
  );
  return response.body.data;
}

async function createRule(
  tokens: Tokens,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; status: string; destinationName: string }> {
  const wallet = await createWallet(tokens, { name: 'Rule target' });
  const response = await api<{ data: { id: string; status: string; destinationName: string } }>(
    context.fastify,
    'POST',
    '/split-rules',
    {
      name: 'Rent rule',
      destinationType: 'wallet',
      destinationId: wallet.id,
      kind: 'fixed',
      value: 10_000,
      priority: 1,
      ...overrides,
    },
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

describe('wallets', () => {
  it('creates, lists, updates and deletes a wallet', async () => {
    const tokens = await onboard(context.fastify);
    const created = await createWallet(tokens, { targetKobo: 100_000 });
    expect(created.balanceKobo).toBe(0);
    expect(created.targetProgressBps).toBe(0);

    const listed = await api<{ data: Array<{ id: string }> }>(
      context.fastify,
      'GET',
      '/wallets',
      undefined,
      tokens.accessToken,
    );
    expect(listed.body.data.map((wallet) => wallet.id)).toEqual([created.id]);

    const updated = await api<{ data: { name: string; targetKobo: number } }>(
      context.fastify,
      'PATCH',
      `/wallets/${created.id}`,
      { name: 'Emergency fund', targetKobo: 200_000 },
      tokens.accessToken,
    );
    expect(updated.body.data).toMatchObject({ name: 'Emergency fund', targetKobo: 200_000 });

    expect(
      (
        await api(
          context.fastify,
          'DELETE',
          `/wallets/${created.id}`,
          undefined,
          tokens.accessToken,
        )
      ).status,
    ).toBe(204);
    expect(
      (await api(context.fastify, 'GET', `/wallets/${created.id}`, undefined, tokens.accessToken))
        .status,
    ).toBe(404);
  });

  it('derives the balance from the ledger and blocks deleting a funded wallet', async () => {
    const tokens = await onboard(context.fastify);
    const wallet = await createWallet(tokens, { targetKobo: 100_000 });
    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: 'sola@example.test' },
    });

    const provider = await context.prisma.ledgerAccount.upsert({
      where: { code: 'provider:balance' },
      update: {},
      create: { code: 'provider:balance', kind: 'asset' },
    });
    const walletAccount = await context.prisma.ledgerAccount.create({
      data: { code: `ext:wallet:${wallet.id}`, kind: 'asset' },
    });
    await context.prisma.ledgerTransaction.create({
      data: {
        kind: 'wallet_allocation',
        idempotencyKey: `wallet-test-${Date.now()}`,
        entries: {
          create: [
            { accountId: walletAccount.id, amountKobo: 25_000n },
            { accountId: provider.id, amountKobo: -25_000n },
          ],
        },
      },
    });

    const fetched = await api<{ data: { balanceKobo: number; targetProgressBps: number } }>(
      context.fastify,
      'GET',
      `/wallets/${wallet.id}`,
      undefined,
      tokens.accessToken,
    );
    expect(fetched.body.data.balanceKobo).toBe(25_000);
    expect(fetched.body.data.targetProgressBps).toBe(2_500);

    expect(
      (await api(context.fastify, 'DELETE', `/wallets/${wallet.id}`, undefined, tokens.accessToken))
        .status,
    ).toBe(409);
    expect(user.id).toBeTruthy();
  });

  it('requests a wallet-to-salary movement and validates the balance', async () => {
    const tokens = await onboard(context.fastify);
    const wallet = await createWallet(tokens);
    const provider = await context.prisma.ledgerAccount.upsert({
      where: { code: 'provider:balance' },
      update: {},
      create: { code: 'provider:balance', kind: 'asset' },
    });
    const walletAccount = await context.prisma.ledgerAccount.create({
      data: { code: `ext:wallet:${wallet.id}`, kind: 'asset' },
    });
    await context.prisma.ledgerTransaction.create({
      data: {
        kind: 'wallet_allocation',
        idempotencyKey: `fund-${Date.now()}`,
        entries: {
          create: [
            { accountId: walletAccount.id, amountKobo: 25_000n },
            { accountId: provider.id, amountKobo: -25_000n },
          ],
        },
      },
    });

    const moved = await api<{ data: { status: string; amountKobo: number; reference: string } }>(
      context.fastify,
      'POST',
      `/wallets/${wallet.id}/move-to-salary`,
      { amountKobo: 10_000 },
      tokens.accessToken,
      { 'idempotency-key': 'wallet-move-test-1' },
    );
    expect(moved.status).toBe(200);
    expect(moved.body.data).toMatchObject({ status: 'pending', amountKobo: 10_000 });
    expect(moved.body.data.reference).toMatch(/^wmv_/);

    // A retried request with the same key replays the original movement.
    const replayed = await api<{ data: { id: string } }>(
      context.fastify,
      'POST',
      `/wallets/${wallet.id}/move-to-salary`,
      { amountKobo: 10_000 },
      tokens.accessToken,
      { 'idempotency-key': 'wallet-move-test-1' },
    );
    expect(replayed.status).toBe(200);

    // The first movement is still pending, so it is reserved: 25k - 10k = 15k.
    expect(
      (
        await api(
          context.fastify,
          'POST',
          `/wallets/${wallet.id}/move-to-salary`,
          { amountKobo: 20_000 },
          tokens.accessToken,
          { 'idempotency-key': 'wallet-move-test-2' },
        )
      ).status,
    ).toBe(400);
  });

  it('enforces ownership and validation', async () => {
    const tokens = await onboard(context.fastify);
    const wallet = await createWallet(tokens);

    const otherTokens = await (async () => {
      const { signup, verifyOtp } = await import('./test-app');
      await signup(context.fastify, { email: 'other@example.test' });
      return verifyOtp(context.fastify, 'other@example.test');
    })();

    expect(
      (
        await api(
          context.fastify,
          'GET',
          `/wallets/${wallet.id}`,
          undefined,
          otherTokens.accessToken,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/wallets',
          { name: 'Bad', category: 'crypto' },
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);
    expect((await api(context.fastify, 'GET', '/wallets')).status).toBe(401);
  });
});

describe('beneficiaries', () => {
  it('resolves the account name and masks the account number', async () => {
    const tokens = await onboard(context.fastify);
    const created = await createBeneficiary(tokens);
    expect(created.maskedAccountNumber).toBe('****6789');

    const stored = await context.prisma.beneficiary.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(stored.accountName).toBe('SALARIED SOLA');
    expect(stored.accountNumberEnc.startsWith('v1:')).toBe(true);
    expect(stored.accountNumberEnc).not.toContain('0123456789');
  });

  it('rejects duplicates and enforces ownership', async () => {
    const tokens = await onboard(context.fastify);
    const created = await createBeneficiary(tokens);

    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/beneficiaries',
          {
            name: 'Duplicate',
            category: 'family',
            bankCode: '058',
            accountNumber: '0123456789',
          },
          tokens.accessToken,
        )
      ).status,
    ).toBe(409);

    const otherTokens = await (async () => {
      const { signup, verifyOtp } = await import('./test-app');
      await signup(context.fastify, { email: 'other@example.test' });
      return verifyOtp(context.fastify, 'other@example.test');
    })();
    expect(
      (
        await api(
          context.fastify,
          'GET',
          `/beneficiaries/${created.id}`,
          undefined,
          otherTokens.accessToken,
        )
      ).status,
    ).toBe(404);
  });

  it('updates details and revalidates changed bank details', async () => {
    const tokens = await onboard(context.fastify);
    const created = await createBeneficiary(tokens);

    const updated = await api<{ data: { name: string; accountName: string } }>(
      context.fastify,
      'PATCH',
      `/beneficiaries/${created.id}`,
      { name: 'Mum', accountNumber: '9876543210' },
      tokens.accessToken,
    );
    expect(updated.body.data.name).toBe('Mum');
    expect(updated.body.data.accountName).toBe('SALARIED SOLA');
  });
});

describe('split rules', () => {
  it('creates a draft rule with its destination, then activates and pauses it', async () => {
    const tokens = await onboard(context.fastify);
    const rule = await createRule(tokens);
    expect(rule.status).toBe('draft');
    expect(rule.destinationName).toBe('Rule target');

    const activated = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      `/split-rules/${rule.id}/activate`,
      undefined,
      tokens.accessToken,
    );
    expect(activated.body.data.status).toBe('active');

    const paused = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      `/split-rules/${rule.id}/pause`,
      undefined,
      tokens.accessToken,
    );
    expect(paused.body.data.status).toBe('paused');
  });

  it('allows only one rule per destination and validates percent totals', async () => {
    const tokens = await onboard(context.fastify);
    const wallet = await createWallet(tokens);

    const first = await api(
      context.fastify,
      'POST',
      '/split-rules',
      {
        name: 'First',
        destinationType: 'wallet',
        destinationId: wallet.id,
        kind: 'percent',
        value: 6_000,
        priority: 1,
      },
      tokens.accessToken,
    );
    expect(first.status).toBe(201);

    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/split-rules',
          {
            name: 'Second',
            destinationType: 'wallet',
            destinationId: wallet.id,
            kind: 'fixed',
            value: 1_000,
            priority: 2,
          },
          tokens.accessToken,
        )
      ).status,
    ).toBe(409);

    const secondWallet = await createWallet(tokens, { name: 'Second wallet' });
    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/split-rules',
          {
            name: 'Too much',
            destinationType: 'wallet',
            destinationId: secondWallet.id,
            kind: 'percent',
            value: 5_000,
            priority: 2,
          },
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);

    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/split-rules',
          {
            name: 'Over 100',
            destinationType: 'wallet',
            destinationId: secondWallet.id,
            kind: 'percent',
            value: 10_001,
            priority: 2,
          },
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);
  });

  it('rejects another user’s destination and lists by status', async () => {
    const tokens = await onboard(context.fastify);
    const wallet = await createWallet(tokens);

    const otherTokens = await (async () => {
      const { signup, verifyOtp } = await import('./test-app');
      await signup(context.fastify, { email: 'other@example.test' });
      return verifyOtp(context.fastify, 'other@example.test');
    })();

    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/split-rules',
          {
            name: 'Steal',
            destinationType: 'wallet',
            destinationId: wallet.id,
            kind: 'fixed',
            value: 1_000,
            priority: 1,
          },
          otherTokens.accessToken,
        )
      ).status,
    ).toBe(404);

    await createRule(tokens);
    const drafts = await api<{ data: unknown[] }>(
      context.fastify,
      'GET',
      '/split-rules?status=draft',
      undefined,
      tokens.accessToken,
    );
    expect(drafts.body.data).toHaveLength(1);
    const active = await api<{ data: unknown[] }>(
      context.fastify,
      'GET',
      '/split-rules?status=active',
      undefined,
      tokens.accessToken,
    );
    expect(active.body.data).toHaveLength(0);
  });
});
