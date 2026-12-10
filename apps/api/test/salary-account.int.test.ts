import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  api,
  CREDENTIALS,
  createTestContext,
  destroyTestContext,
  onboard,
  resetTestState,
} from './test-app';
import type { TestContext, Tokens } from './test-app';

const BVN = '12345678901';

let context: TestContext;

async function verifyKyc(tokens: Tokens): Promise<void> {
  const started = await api<{ data: { reference: string } }>(
    context.fastify,
    'POST',
    '/kyc/verify',
    { identifierType: 'bvn', identifier: BVN },
    tokens.accessToken,
  );
  await api(
    context.fastify,
    'POST',
    '/kyc/liveness',
    { reference: started.body.data.reference },
    tokens.accessToken,
  );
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

describe('salary account (FR-07)', () => {
  it('requires authentication and KYC approval', async () => {
    expect((await api(context.fastify, 'GET', '/salary-account')).status).toBe(401);

    const tokens = await onboard(context.fastify);
    expect(
      (await api(context.fastify, 'GET', '/salary-account', undefined, tokens.accessToken)).status,
    ).toBe(404);
    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/salary-account/provision',
          undefined,
          tokens.accessToken,
        )
      ).status,
    ).toBe(403);
  });

  it('provisions once through the payments port and stores the number encrypted', async () => {
    const tokens = await onboard(context.fastify);
    await verifyKyc(tokens);

    const first = await api<{
      data: { accountNumber: string; accountName: string; bankName: string };
    }>(context.fastify, 'POST', '/salary-account/provision', undefined, tokens.accessToken);
    expect(first.status).toBe(200);
    expect(first.body.data.accountNumber).toMatch(/^\d{10}$/);
    expect(first.body.data.bankName).toBe('Wema Bank');

    const stored = await context.prisma.salaryAccount.findFirstOrThrow({
      where: { user: { email: CREDENTIALS.email } },
    });
    expect(stored.accountNumberEnc).not.toContain(first.body.data.accountNumber);
    expect(stored.accountNumberEnc?.startsWith('v1:')).toBe(true);

    const second = await api<{ data: { accountNumber: string } }>(
      context.fastify,
      'POST',
      '/salary-account/provision',
      undefined,
      tokens.accessToken,
    );
    expect(second.body.data.accountNumber).toBe(first.body.data.accountNumber);

    const fetched = await api<{ data: { accountNumber: string } }>(
      context.fastify,
      'GET',
      '/salary-account',
      undefined,
      tokens.accessToken,
    );
    expect(fetched.body.data.accountNumber).toBe(first.body.data.accountNumber);
  });
});
