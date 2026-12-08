import type { FastifyRequest } from 'fastify';

/**
 * Fastify request with the raw request bytes preserved. Requires the Nest
 * application to be created with `{ rawBody: true }` (PRD §11.2 step 1).
 */
export type RawBodyRequest = FastifyRequest & { rawBody?: Buffer };
