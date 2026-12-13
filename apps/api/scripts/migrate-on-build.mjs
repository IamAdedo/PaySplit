import { spawnSync } from 'node:child_process';

import { migrationDecision } from '../dist/migrate-policy.js';

/**
 * Applies pending Prisma migrations during a production Vercel build so a
 * fresh database gets its tables (otherwise every request fails with
 * "The table public.users does not exist"). `prisma migrate deploy` is
 * idempotent and only applies migrations that have not run yet; if it fails,
 * the build fails and the previous deployment keeps serving.
 *
 * Prisma reads the connection string through `prisma.config.ts`, which also
 * accepts the Vercel integration variable names.
 */
const decision = migrationDecision(process.env);

if (!decision.run) {
  console.log(`[migrate-on-build] skipped: ${decision.reason}`);
  process.exit(0);
}

console.log('[migrate-on-build] applying pending migrations');
const result = spawnSync('prisma', ['migrate', 'deploy'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.status !== 0) {
  console.error('[migrate-on-build] prisma migrate deploy failed');
  process.exit(result.status ?? 1);
}
