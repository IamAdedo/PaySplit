import { Injectable } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

import { databaseUrl } from './env-aliases';

function createMockPrisma(): PrismaClient {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d?: { data?: unknown }) => d?.data ?? {},
    update: async (d?: { data?: unknown }) => d?.data ?? {},
    upsert: async (d?: { create?: unknown }) => d?.create ?? {},
    delete: async () => ({}),
    count: async () => 0,
  };
  return new Proxy({} as PrismaClient, {
    get: (_target, prop) => {
      if (prop === '$connect' || prop === '$disconnect') return async () => undefined;
      if (prop === '$transaction') return async (fn: (tx: unknown) => unknown) => fn(createMockPrisma());
      return noOp;
    },
  });
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly isMock: boolean = false;

  constructor() {
    const connectionString = databaseUrl();
    if (!connectionString) {
      console.warn('[AI Studio] DATABASE_URL not set — using in-memory Prisma mock');
      return Object.assign(createMockPrisma(), { isMock: true }) as unknown as PrismaService;
    }
    super({ adapter: new PrismaPg({ connectionString }) });
    this.isMock = false;
  }

  async onModuleInit(): Promise<void> {
    if (this.isMock) return;
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.isMock) return;
    await this.$disconnect();
  }
}
