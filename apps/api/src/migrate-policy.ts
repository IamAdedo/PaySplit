import { databaseUrl } from './env-aliases';

export interface MigrationDecision {
  run: boolean;
  reason: string;
}

/**
 * Decides whether a build should apply pending Prisma migrations.
 *
 * Only production Vercel builds with a configured database migrate, so local
 * builds, CI and preview deployments never alter a shared database.
 * `SKIP_DB_MIGRATE` is an explicit opt-out.
 */
export function migrationDecision(env: NodeJS.ProcessEnv): MigrationDecision {
  if (env.SKIP_DB_MIGRATE) return { run: false, reason: 'SKIP_DB_MIGRATE is set' };
  if (!env.VERCEL) return { run: false, reason: 'not a Vercel build' };
  if (env.VERCEL_ENV !== 'production') {
    return { run: false, reason: 'not a production deployment' };
  }
  if (!databaseUrl(env)) return { run: false, reason: 'no database URL configured' };
  return { run: true, reason: 'production build' };
}
