import helmet from '@fastify/helmet';
import type { FastifyInstance } from 'fastify';

/**
 * Security headers (PRD S12). CSP is locked down because the API only serves
 * JSON; HSTS is enabled in production only (it requires HTTPS).
 */
export async function configureSecurityHeaders(
  fastify: FastifyInstance,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  await fastify.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: env.NODE_ENV === 'production' ? { maxAge: 15_552_000, includeSubDomains: true } : false,
  });
}
