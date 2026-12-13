import { defineConfig } from 'prisma/config';

import { databaseUrl } from './src/env-aliases';

try {
  if (!databaseUrl()) process.loadEnvFile();
} catch {
  // No .env file present; rely on the process environment.
}

const url = databaseUrl();

/**
 * The datasource URL is only wired when DATABASE_URL is set, so code paths
 * that do not need a database (notably `prisma generate` during install on
 * CI/Vercel) can run without it. Commands that do need it (`migrate`,
 * `db push`, ...) fail with a clear message if it is missing.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  ...(url ? { datasource: { url } } : {}),
});
