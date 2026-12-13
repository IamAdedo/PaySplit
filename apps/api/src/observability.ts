import { randomUUID } from 'node:crypto';

import type { NestFastifyApplication } from '@nestjs/platform-fastify';

type AdapterFastifyInstance = ReturnType<ReturnType<NestFastifyApplication['getHttpAdapter']>['getInstance']>;

/**
 * Correlation ids for every request (N7): reuses an incoming `x-request-id`
 * or generates one, echoes it in the response header, and leaves it on
 * `request.id` so structured logs can trace a request end to end.
 */
export function configureRequestIds(fastify: AdapterFastifyInstance): void {
  fastify.addHook('onRequest', (request, reply, done) => {
    const incoming = request.headers['x-request-id'];
    request.id = typeof incoming === 'string' && incoming.length > 0 ? incoming : randomUUID();
    reply.header('x-request-id', request.id);
    done();
  });
}
