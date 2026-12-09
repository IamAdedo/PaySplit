import { defineConfig, devices } from '@playwright/test';

const API_URL = 'http://127.0.0.1:4000';
const FAKE_PROVIDER_URL = 'http://127.0.0.1:4010';
const WEB_URL = 'http://127.0.0.1:3000';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node ../fake-provider/dist/server.js',
      url: `${FAKE_PROVIDER_URL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { PORT: '4010' },
    },
    {
      command: 'node ../api/dist/main.js',
      url: `${API_URL}/v1/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        PORT: '4000',
        APP_ORIGIN: 'http://127.0.0.1:3000',
        DATABASE_URL: 'postgresql://paysplit:paysplit@localhost:5432/paysplit_dev',
        JWT_ACCESS_SECRET: 'e2e-access-secret',
        FIELD_ENCRYPTION_KEY: 'e2e-field-encryption-key',
        FAKE_PROVIDER_URL,
        PAYSTACK_WEBHOOK_SIGNING_SECRET: 'e2e-webhook-secret',
        MONO_WEBHOOK_SECRET: 'e2e-mono-secret',
      },
    },
    {
      command: 'pnpm start',
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
