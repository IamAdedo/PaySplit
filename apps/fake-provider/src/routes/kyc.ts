import { randomUUID } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

import { state } from '../state';

function result(
  verified: boolean,
  legalName: string | null,
): {
  verified: boolean;
  legal_name: string | null;
  reference: string;
} {
  return {
    verified,
    legal_name: verified ? legalName : null,
    reference: `kyc_${randomUUID()}`,
  };
}

export async function kycRoutes(app: FastifyInstance): Promise<void> {
  app.post('/kyc/bvn', async (request) => {
    const body = request.body as { bvn?: string };
    const bvn = body.bvn ?? '';
    const formatValid = /^\d{11}$/.test(bvn) && bvn !== '00000000000';
    const { bvnVerified, bvnName } = state.scenario.kyc;
    return result(formatValid && bvnVerified, bvnName);
  });

  app.post('/kyc/nin', async (request) => {
    const body = request.body as { nin?: string };
    const nin = body.nin ?? '';
    const formatValid = /^\d{11}$/.test(nin) && nin !== '00000000000';
    const { ninVerified, ninName } = state.scenario.kyc;
    return result(formatValid && ninVerified, ninName);
  });

  app.post('/kyc/match-name', async (request) => {
    const body = request.body as { first_name?: string; last_name?: string; bvn?: string };
    const fullName = `${body.first_name ?? ''} ${body.last_name ?? ''}`.trim().toUpperCase();
    const matched = fullName === (state.scenario.kyc.bvnName ?? '').toUpperCase();
    return {
      matched,
      score: matched ? 1 : 0.4,
      reference: `kyc_match_${randomUUID()}`,
    };
  });
}
