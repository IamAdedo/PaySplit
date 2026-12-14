import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

function createMockPrisma(): PrismaClient {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d?: { data?: unknown }) => d?.data ?? {},
    update: async (d?: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  };
  return new Proxy({} as PrismaClient, {
    get: (_target, prop) => {
      if (prop === '$connect' || prop === '$disconnect') return async () => undefined;
      return noOp;
    },
  });
}

/** Creates a Prisma client for the worker process. */
export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) {
    if (process.env.NODE_ENV === 'production') {
      // Never let a production worker silently run against a no-op database.
      throw new Error('DATABASE_URL is required in production');
    }
    console.warn('[AI Studio] DATABASE_URL not set — using mock PrismaClient');
    return createMockPrisma();
  }
  try {
    return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
    console.warn('[AI Studio] Database not connected — using mock PrismaClient');
    return createMockPrisma();
  }
}
