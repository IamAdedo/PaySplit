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
      const corsOrigins = [
        env.APP_ORIGIN ?? 'http://localhost:3000',
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
        process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : undefined,
      ].filter((origin): origin is string => Boolean(origin));

      app.enableCors({
        origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['content-type', 'authorization', 'x-step-up-token'],
      });
      app.enableShutdownHooks();
      await app.init();
      await fastify.ready();
      cachedApp = app;
      return app;
    })().catch((err: unknown) => {
      initPromise = undefined;
      throw err;
    });
  }
  return initPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const app = await createApp();
    const fastify = app.getHttpAdapter().getInstance();
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        res.off('finish', onDone);
        res.off('close', onDone);
        res.off('error', onError);
      };
      const onDone = () => {
        cleanup();
        resolve();
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      res.once('finish', onDone);
      res.once('close', onDone);
      res.once('error', onError);
      fastify.server.emit('request', req, res);
      if (res.writableEnded) {
        onDone();
      }
    });
  } catch (err) {
    console.error('[api] unhandled request/bootstrap error:', err);
    if (!res.writableEnded) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: {
            code: 'SERVER_ERROR',
            // Never expose internal error messages or stack details.
            message: 'Internal server error',
          },
        }),
      );
    }
  }
}

export async function start(): Promise<void> {
  const env = loadEnv();
  const app = await createApp();
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
}

if (!process.env.VERCEL && require.main === module) {
  void start();
}
