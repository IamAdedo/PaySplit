import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';

import { adminRoutes } from './routes/admin';
import { bankDataRoutes } from './routes/bank-data';
import { kycRoutes } from './routes/kyc';
import { notificationRoutes } from './routes/notifications';
import { paymentRoutes } from './routes/payment';

/** Builds the fake provider server (Paystack, KYC and bank feed doubles). */
export function buildApp(options: { logger?: boolean } = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });

  app.get('/health', async () => ({ status: 'ok', service: 'fake-provider' }));

  app.register(adminRoutes);
  app.register(paymentRoutes);
  app.register(kycRoutes);
  app.register(bankDataRoutes);
  app.register(notificationRoutes);

  return app;
}
