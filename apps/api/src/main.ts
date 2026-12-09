import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { AppModule } from './app.module';
import { loadEnv } from './config';
import { configureRequestIds } from './observability';
import { configureSecurityHeaders } from './security';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true }),
    { rawBody: true },
  );
  configureRequestIds(app.getHttpAdapter().getInstance());
  await configureSecurityHeaders(app.getHttpAdapter().getInstance());
  app.setGlobalPrefix(env.API_PREFIX ?? 'v1');
  app.enableCors({
    origin: env.APP_ORIGIN ?? 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'authorization', 'x-step-up-token'],
  });
  app.enableShutdownHooks();
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
}

void bootstrap();
