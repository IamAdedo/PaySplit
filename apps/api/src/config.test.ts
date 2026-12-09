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
    });
    expect(env.NODE_ENV).toBe('production');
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
