import { defineConfig, env } from 'prisma/config';

try {
  if (!process.env.DATABASE_URL) process.loadEnvFile();
} catch {
  // No .env file present; rely on the process environment.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
