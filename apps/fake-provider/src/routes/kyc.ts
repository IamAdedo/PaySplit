import { randomUUID } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

const VERIFIED_NAME = 'SALARIED SOLA';

export async function kycRoutes(app: FastifyInstance): Promise<void> {
  app.post('/kyc/bvn', async (request) => {
    const body = request.body as { bvn?: string };
    const bvn = body.bvn ?? '';
    const verified = /^\d{11}$/.test(bvn) && bvn !== '00000000000';
    return {
      verified,
      legal_name: verified ? VERIFIED_NAME : null,
      reference: `kyc_bvn_${randomUUID()}`,
    };
  });

  app.post('/kyc/nin', async (request) => {
    const body = request.body as { nin?: string };
    const nin = body.nin ?? '';
    const verified = /^\d{11}$/.test(nin) && nin !== '00000000000';
    return {
      verified,
      legal_name: verified ? VERIFIED_NAME : null,
      reference: `kyc_nin_${randomUUID()}`,
    };
  });

  app.post('/kyc/match-name', async (request) => {
    const body = request.body as { first_name?: string; last_name?: string; bvn?: string };
    const fullName = `${body.first_name ?? ''} ${body.last_name ?? ''}`.trim().toUpperCase();
    const matched = fullName === VERIFIED_NAME;
    return {
      matched,
      score: matched ? 1 : 0.4,
      reference: `kyc_match_${randomUUID()}`,
    };
  });
}
