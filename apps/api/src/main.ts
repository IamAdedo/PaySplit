import 'reflect-metadata';

import type { IncomingMessage, ServerResponse } from 'node:http';

import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { AppModule } from './app.module';
import { loadEnv } from './config';
import { configureRequestIds } from './observability';
import { configureSecurityHeaders } from './security';

let cachedApp: NestFastifyApplication | undefined;
let initPromise: Promise<NestFastifyApplication> | undefined;

export async function createApp(): Promise<NestFastifyApplication> {
  if (cachedApp) {
    return cachedApp;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const env = loadEnv();
      const app = await NestFactory.create<NestFastifyApplication>(
        AppModule,
        new FastifyAdapter({ logger: true }),
        { rawBody: true },
      );
      const fastify = app.getHttpAdapter().getInstance();
      configureRequestIds(fastify);
      await configureSecurityHeaders(fastify);
      const defaultPrefix = process.env.VERCEL ? 'api/v1' : 'v1';
      app.setGlobalPrefix(env.API_PREFIX ?? defaultPrefix);
      app.enableCors({
        origin: env.APP_ORIGIN ?? 'http://localhost:3000',
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['content-type', 'authorization', 'x-step-up-token'],
      });
      app.enableShutdownHooks();
      await app.init();
      await fastify.ready();
      cachedApp = app;
      return app;
    })();
  }
  return initPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await createApp();
  const fastify = app.getHttpAdapter().getInstance();
  fastify.server.emit('request', req, res);
}

async function start(): Promise<void> {
  const env = loadEnv();
  const app = await createApp();
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
}

if (!process.env.VERCEL && require.main === module) {
  void start();
}
