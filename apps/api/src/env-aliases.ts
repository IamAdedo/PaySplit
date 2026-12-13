/**
 * Canonical environment names mapped to the aliases hosting integrations
 * provide (the Vercel Neon/Redis integrations prefix variables with the
 * project name, e.g. PAYSPLIT_DB_DATABASE_URL_UNPOOLED). The canonical name
 * always wins; otherwise the first alias with a value is used.
 */
const ENV_ALIASES: Record<string, readonly string[]> = {
  DATABASE_URL: [
    'PAYSPLIT_DB_DATABASE_URL_UNPOOLED',
    'PAYSPLIT_DB_POSTGRES_URL_NON_POOLING',
    'PAYSPLIT_DB_DATABASE_URL',
    'PAYSPLIT_DB_POSTGRES_URL',
  ],
  REDIS_URL: ['PAYSPLIT_REDIS_URL'],
};

/** Returns a copy of `source` with canonical keys filled from their aliases. */
export function withEnvAliases(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const resolved: NodeJS.ProcessEnv = { ...source };
  for (const [key, aliases] of Object.entries(ENV_ALIASES)) {
    if (resolved[key]) continue;
    const alias = aliases.find((name) => source[name]);
    if (alias) {
      resolved[key] = source[alias];
    }
  }
  return resolved;
}

/** The database URL from either the canonical name or an integration alias. */
export function databaseUrl(source: NodeJS.ProcessEnv = process.env): string | undefined {
  return withEnvAliases(source).DATABASE_URL;
}
