import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { AppModule } from './app.module';
import { loadEnv } from './config';

async function bootstrap(): Promise<void> {
  loadEnv();
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true }),
    { rawBody: true },
  );
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();
  await app.listen({ port: Number(process.env.PORT ?? 4000), host: '0.0.0.0' });
}

void bootstrap();
