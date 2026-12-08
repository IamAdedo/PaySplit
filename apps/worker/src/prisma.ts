import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

/** Creates a Prisma client for the worker process. */
export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
