import helmet from '@fastify/helmet';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

type AdapterFastifyInstance = ReturnType<ReturnType<NestFastifyApplication['getHttpAdapter']>['getInstance']>;

/**
 * Security headers (PRD S12). CSP is locked down because the API only serves
 * JSON; HSTS is enabled in production only (it requires HTTPS).
 */
export async function configureSecurityHeaders(
  fastify: AdapterFastifyInstance,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  await fastify.register(helmet as unknown as Parameters<AdapterFastifyInstance['register']>[0], {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: env.NODE_ENV === 'production' ? { maxAge: 15_552_000, includeSubDomains: true } : false,
  });
}
