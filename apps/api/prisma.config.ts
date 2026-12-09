import { defineConfig } from 'prisma/config';

try {
  if (!process.env.DATABASE_URL) process.loadEnvFile();
} catch {
  // No .env file present; rely on the process environment.
}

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
  ...(process.env.DATABASE_URL ? { datasource: { url: process.env.DATABASE_URL } } : {}),
});
