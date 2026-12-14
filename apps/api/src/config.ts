import { z } from 'zod';

import { withEnvAliases } from './env-aliases';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65_535).default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1).optional(),
  JWT_ACCESS_SECRET: z.string().min(16).optional(),
  ADMIN_JWT_SECRET: z.string().min(16).optional(),
  FIELD_ENCRYPTION_KEY: z.string().min(16).optional(),
  FIELD_ENCRYPTION_PREVIOUS_KEYS: z.string().optional(),
  APP_ORIGIN: z.string().url().optional(),
  FAKE_PROVIDER_URL: z.string().url().optional(),
  API_PREFIX: z.string().min(1).optional(),
  PROVIDER_MODE: z.enum(['fake', 'real']).default('fake'),
  PAYSTACK_WEBHOOK_SIGNING_SECRET: z.string().optional(),
  MONO_WEBHOOK_SECRET: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

const PRODUCTION_REQUIRED = [
  'JWT_ACCESS_SECRET',
  'ADMIN_JWT_SECRET',
  'FIELD_ENCRYPTION_KEY',
  'APP_ORIGIN',
  'REDIS_URL',
] as const;

function resolveEnvWithVercelDefaults(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const resolved = withEnvAliases(source);
  if (!resolved.APP_ORIGIN && resolved.VERCEL) {
    const host = resolved.VERCEL_PROJECT_PRODUCTION_URL ?? resolved.VERCEL_URL;
    if (host) {
      resolved.APP_ORIGIN = host.startsWith('http') ? host : `https://${host}`;
    }
  }
  return resolved;
}

/** Validates the environment, refusing to boot on bad or missing values. */
export function validateEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const resolved = resolveEnvWithVercelDefaults(source);
  const parsed = envSchema.safeParse(resolved);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  if (parsed.data.NODE_ENV === 'production') {
    const missing = PRODUCTION_REQUIRED.filter((key) => !resolved[key]);
    if (missing.length > 0) {
      throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
    }
    if (parsed.data.PROVIDER_MODE !== 'real') {
      throw new Error(
        'PROVIDER_MODE must be "real" in production: the fake provider is not allowed',
      );
    }
  }

  return parsed.data;
}

/** Loads `.env` when needed, then validates the environment. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  if (!withEnvAliases(source).DATABASE_URL) {
    try {
      process.loadEnvFile();
    } catch {
      // No .env file present; rely on the process environment.
    }
  }
  return validateEnv(source);
}
