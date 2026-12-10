import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  api,
  CREDENTIALS,
  createTestContext,
  destroyTestContext,
  onboard,
  resetTestState,
} from './test-app';
import type { TestContext } from './test-app';

const BVN = '12345678901';
const NIN = '10987654321';

let context: TestContext;

async function setKycScenario(kyc: Record<string, unknown>): Promise<void> {
  await context.fakeProvider.inject({
    method: 'POST',
    url: '/__admin/scenario',
    payload: { kyc },
  });
}

async function startVerification(
  accessToken: string,
  identifierType: 'bvn' | 'nin' = 'bvn',
  identifier = BVN,
): Promise<{ reference: string; status: string; nextStep?: string }> {
  const response = await api<{
    data: { reference: string; status: string; nextStep?: string };
  }>(context.fastify, 'POST', '/kyc/verify', { identifierType, identifier }, accessToken);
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

describe('KYC verification (FR-04)', () => {
  it('starts with one identifier and stores only a hash', async () => {
    const tokens = await onboard(context.fastify);
    const started = await startVerification(tokens.accessToken);

    expect(started.status).toBe('in_review');
    expect(started.nextStep).toBe('liveness');

    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.kycStatus).toBe('in_review');
    expect(user.bvnHash).toMatch(/^[0-9a-f]{64}$/);
    expect(user.bvnHash).not.toContain(BVN);
    expect(user.ninHash).toBeNull();
  });

  it('supports the NIN path', async () => {
    const tokens = await onboard(context.fastify);
    await startVerification(tokens.accessToken, 'nin', NIN);

    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.ninHash).toMatch(/^[0-9a-f]{64}$/);
    expect(user.bvnHash).toBeNull();
  });

  it('completes liveness and approves the user', async () => {
    const tokens = await onboard(context.fastify);
    const started = await startVerification(tokens.accessToken);

    const done = await api<{ data: { kycStatus: string; status: string } }>(
      context.fastify,
      'POST',
      '/kyc/liveness',
      { reference: started.reference },
      tokens.accessToken,
    );
    expect(done.body.data).toEqual({ kycStatus: 'verified', status: 'approved' });

    const status = await api<{
      data: { kycStatus: string; verification: { livenessStatus: string } | null };
    }>(context.fastify, 'GET', '/kyc/status', undefined, tokens.accessToken);
    expect(status.body.data.kycStatus).toBe('verified');
    expect(status.body.data.verification?.livenessStatus).toBe('approved');
  });

  it('marks the user failed when liveness is rejected', async () => {
    const tokens = await onboard(context.fastify);
    const started = await startVerification(tokens.accessToken);
    await setKycScenario({ livenessVerified: false });

    const done = await api<{ data: { kycStatus: string; status: string } }>(
      context.fastify,
      'POST',
      '/kyc/liveness',
      { reference: started.reference },
      tokens.accessToken,
    );
    expect(done.body.data).toEqual({ kycStatus: 'failed', status: 'rejected' });
  });

  it('marks the user failed when the identity is rejected', async () => {
    await setKycScenario({ bvnVerified: false });
    const tokens = await onboard(context.fastify);
    const started = await startVerification(tokens.accessToken);

    expect(started.status).toBe('rejected');
    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.kycStatus).toBe('failed');
  });

  it('requires a pending verification for liveness', async () => {
    const tokens = await onboard(context.fastify);
    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/kyc/liveness',
          { reference: 'missing' },
          tokens.accessToken,
        )
      ).status,
    ).toBe(404);

    const started = await startVerification(tokens.accessToken);
    await api(
      context.fastify,
      'POST',
      '/kyc/liveness',
      { reference: started.reference },
      tokens.accessToken,
    );
    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/kyc/liveness',
          { reference: started.reference },
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);
  });

  it('requires authentication and validates identifiers', async () => {
    expect(
      (
        await api(context.fastify, 'POST', '/kyc/verify', {
          identifierType: 'bvn',
          identifier: BVN,
        })
      ).status,
    ).toBe(401);

    const tokens = await onboard(context.fastify);
    expect(
      (
        await api(
          context.fastify,
          'POST',
          '/kyc/verify',
          { identifierType: 'bvn', identifier: '123' },
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);
  });
});
