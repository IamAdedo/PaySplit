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
  const reference = `kyc_${randomUUID()}`;
  state.kycResults.set(reference, { verified, legalName });
  return {
    verified,
    legal_name: verified ? legalName : null,
    reference,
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

  app.get('/kyc/status/:reference', async (request, reply) => {
    const { reference } = request.params as { reference: string };
    const record = state.kycResults.get(reference);
    if (!record) {
      return reply.code(404).send({ status: false, message: 'kyc reference not found' });
    }
    return {
      status: true,
      data: {
        reference,
        status: record.verified ? 'approved' : 'rejected',
        legal_name: record.legalName,
      },
    };
  });

  app.post('/kyc/liveness', async (request, reply) => {
    const body = request.body as { reference?: string };
    const record = body.reference ? state.kycResults.get(body.reference) : undefined;
    if (!record) {
      return reply.code(404).send({ status: false, message: 'kyc reference not found' });
    }
    return {
      status: true,
      data: {
        reference: body.reference,
        status: state.scenario.kyc.livenessVerified ? 'approved' : 'rejected',
      },
    };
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
