/** Loads `.env` when the database URL is not already in the environment. */
export function loadEnv(): void {
  if (!process.env.DATABASE_URL) {
    try {
      process.loadEnvFile();
    } catch {
      // No .env file present; rely on the process environment.
    }
  }
}
