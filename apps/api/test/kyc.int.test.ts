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

describe('KYC verification (A3)', () => {
  it('verifies identity, stores the legal name and only hashes identifiers', async () => {
    const tokens = await onboard(context.fastify);
    const response = await api<{ data: { kycStatus: string; legalName: string } }>(
      context.fastify,
      'POST',
      '/kyc/verify',
      { bvn: BVN, nin: NIN },
      tokens.accessToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ kycStatus: 'verified', legalName: 'SALARIED SOLA' });

    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.kycStatus).toBe('verified');
    expect(user.legalName).toBe('SALARIED SOLA');
    expect(user.bvnHash).toMatch(/^[0-9a-f]{64}$/);
    expect(user.ninHash).toMatch(/^[0-9a-f]{64}$/);
    expect(user.bvnHash).not.toContain(BVN);
    expect(JSON.stringify(response.body)).not.toContain(BVN);
    expect(JSON.stringify(response.body)).not.toContain(NIN);
  });

  it('blocks when the BVN and NIN names mismatch', async () => {
    const tokens = await onboard(context.fastify);
    await setKycScenario({ ninName: 'JOHN DOE' });

    const response = await api(
      context.fastify,
      'POST',
      '/kyc/verify',
      { bvn: BVN, nin: NIN },
      tokens.accessToken,
    );
    expect(response.status).toBe(403);

    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.kycStatus).toBe('name_mismatch');
    expect(user.legalName).toBeNull();
  });

  it('fails when the provider cannot verify an identifier', async () => {
    const tokens = await onboard(context.fastify);
    await setKycScenario({ bvnVerified: false });

    const response = await api(
      context.fastify,
      'POST',
      '/kyc/verify',
      { bvn: BVN, nin: NIN },
      tokens.accessToken,
    );
    expect(response.status).toBe(422);

    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.kycStatus).toBe('failed');
  });

  it('requires authentication', async () => {
    const response = await api(context.fastify, 'POST', '/kyc/verify', { bvn: BVN, nin: NIN });
    expect(response.status).toBe(401);
  });

  it('validates the identifiers', async () => {
    const tokens = await onboard(context.fastify);
    const response = await api(
      context.fastify,
      'POST',
      '/kyc/verify',
      { bvn: '123', nin: NIN },
      tokens.accessToken,
    );
    expect(response.status).toBe(400);
  });
});
