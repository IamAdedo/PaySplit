import 'reflect-metadata';

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from '../app.module';
import { loadEnv } from '../config';

async function main(): Promise<void> {
  loadEnv();
  // Only needed to instantiate the app for document generation; never a real key.
  process.env.FIELD_ENCRYPTION_KEY ??= 'openapi-doc-generation-key';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
    logger: ['error'],
  });
  app.setGlobalPrefix('v1');

  const config = new DocumentBuilder()
    .setTitle('PaySplit API')
    .setDescription(
      'Salary splitting for Nigeria: auth, KYC, salary accounts, wallets, beneficiaries, split rules, admin.',
    )
    .setVersion('2.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);

  const outputPath = resolve(__dirname, '../../../../docs/openapi.json');
  writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`);
  console.log(`OpenAPI document written to ${outputPath}`);

  await app.close();
}

void main().catch((error: unknown) => {
  console.error('OPENAPI_GENERATION_FAILED', error);
  process.exitCode = 1;
});
