import { describe, expect, it } from 'vitest';

import { loadEnv, validateEnv } from './config';

describe('validateEnv', () => {
  it('applies development defaults', () => {
    const env = validateEnv({ DATABASE_URL: 'postgresql://localhost/dev' });
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.PROVIDER_MODE).toBe('fake');
  });

  it('coerces the port and rejects invalid values', () => {
    expect(validateEnv({ DATABASE_URL: 'x', PORT: '4100' }).PORT).toBe(4100);
    expect(() => validateEnv({ DATABASE_URL: 'x', PORT: 'nope' })).toThrow(
      /Invalid environment configuration/,
    );
    expect(() => validateEnv({ DATABASE_URL: 'x', PORT: '70000' })).toThrow(/PORT/);
  });

  it('requires DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects malformed URLs and modes', () => {
    expect(() => validateEnv({ DATABASE_URL: 'x', APP_ORIGIN: 'not-a-url' })).toThrow(/APP_ORIGIN/);
    expect(() => validateEnv({ DATABASE_URL: 'x', PROVIDER_MODE: 'sandbox' as 'fake' })).toThrow(
      /PROVIDER_MODE/,
    );
  });

  it('maps the Vercel integration variable names', () => {
    const env = validateEnv({
      PAYSPLIT_DB_DATABASE_URL_UNPOOLED: 'postgresql://neon/db',
      PAYSPLIT_REDIS_URL: 'rediss://redis.example:6379',
    });
    expect(env.DATABASE_URL).toBe('postgresql://neon/db');
    expect(env.REDIS_URL).toBe('rediss://redis.example:6379');
  });

  it('prefers the canonical names over the aliases', () => {
    const env = validateEnv({
      DATABASE_URL: 'postgresql://direct/db',
      PAYSPLIT_DB_DATABASE_URL_UNPOOLED: 'postgresql://neon/db',
      REDIS_URL: 'redis://direct:6379',
      PAYSPLIT_REDIS_URL: 'rediss://redis.example:6379',
    });
    expect(env.DATABASE_URL).toBe('postgresql://direct/db');
    expect(env.REDIS_URL).toBe('redis://direct:6379');
  });

  it('counts aliased values for the production requirements', () => {
    const env = validateEnv({
      PAYSPLIT_DB_DATABASE_URL_UNPOOLED: 'postgresql://neon/db',
      PAYSPLIT_REDIS_URL: 'rediss://redis.example:6379',
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(16),
      ADMIN_JWT_SECRET: 'b'.repeat(16),
      FIELD_ENCRYPTION_KEY: 'c'.repeat(16),
      APP_ORIGIN: 'https://app.example.test',
      PROVIDER_MODE: 'real',
    });
    expect(env.NODE_ENV).toBe('production');
  });

  it('requires the production secrets in production', () => {
    expect(() => validateEnv({ DATABASE_URL: 'x', NODE_ENV: 'production' })).toThrow(
      /Missing required production environment variables/,
    );

    const env = validateEnv({
      DATABASE_URL: 'x',
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(16),
      ADMIN_JWT_SECRET: 'b'.repeat(16),
      FIELD_ENCRYPTION_KEY: 'c'.repeat(16),
      APP_ORIGIN: 'https://app.example.test',
      REDIS_URL: 'redis://localhost:6379',
      PROVIDER_MODE: 'real',
    });
    expect(env.NODE_ENV).toBe('production');
  });

  it('refuses the fake provider in production', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: 'x',
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'a'.repeat(16),
        ADMIN_JWT_SECRET: 'b'.repeat(16),
        FIELD_ENCRYPTION_KEY: 'c'.repeat(16),
        APP_ORIGIN: 'https://app.example.test',
        REDIS_URL: 'redis://localhost:6379',
        PROVIDER_MODE: 'fake',
      }),
    ).toThrow(/PROVIDER_MODE/);
  });
});

describe('loadEnv', () => {
  it('validates an explicitly provided environment without loading a file', () => {
    expect(loadEnv({ DATABASE_URL: 'postgresql://localhost/dev' }).PORT).toBe(4000);
  });

  it('fails cleanly when no .env exists and nothing is provided', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });
});
