import { describe, expect, it } from 'vitest';

import { migrationDecision } from './migrate-policy';

const productionBuild = {
  VERCEL: '1',
  VERCEL_ENV: 'production',
  PAYSPLIT_DB_DATABASE_URL_UNPOOLED: 'postgres://user:pass@host/db',
};

describe('migrationDecision', () => {
  it('migrates on a production Vercel build that has a database URL', () => {
    expect(migrationDecision(productionBuild)).toEqual({ run: true, reason: 'production build' });
  });

  it('accepts the canonical DATABASE_URL as well as integration aliases', () => {
    const env = { VERCEL: '1', VERCEL_ENV: 'production', DATABASE_URL: 'postgres://host/db' };
    expect(migrationDecision(env).run).toBe(true);
  });

  it('skips outside Vercel so local and CI builds never touch a database', () => {
    const { VERCEL: _vercel, ...env } = productionBuild;
    expect(migrationDecision(env)).toEqual({ run: false, reason: 'not a Vercel build' });
  });

  it('skips preview and development deployments', () => {
    expect(migrationDecision({ ...productionBuild, VERCEL_ENV: 'preview' })).toEqual({
      run: false,
      reason: 'not a production deployment',
    });
  });

  it('skips with a clear reason when no database URL is configured', () => {
    expect(migrationDecision({ VERCEL: '1', VERCEL_ENV: 'production' })).toEqual({
      run: false,
      reason: 'no database URL configured',
    });
  });

  it('honours the SKIP_DB_MIGRATE opt-out', () => {
    expect(migrationDecision({ ...productionBuild, SKIP_DB_MIGRATE: '1' })).toEqual({
      run: false,
      reason: 'SKIP_DB_MIGRATE is set',
    });
  });
});
