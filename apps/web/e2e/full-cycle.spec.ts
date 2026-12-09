import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import { Client } from 'pg';

import { createPlan, onboard } from './support';

const DATABASE_URL = 'postgresql://paysplit:paysplit@localhost:5432/paysplit_dev';
const FAKE_PROVIDER_URL = 'http://127.0.0.1:4010';

test('full cycle: run now, worker execution, history and CSV export', async ({ page, request }) => {
  test.setTimeout(180_000);

  const { email } = await onboard(page, request);
  await createPlan(page);

  // E2E fast-forward: bypass the real 6-hour first-debit delay for this user.
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  await db.query(
    `UPDATE mandates SET first_debit_after = now() - interval '1 minute'
     FROM bank_links, users
     WHERE mandates.bank_link_id = bank_links.id
       AND bank_links.user_id = users.id
       AND users.email = $1`,
    [email],
  );
  await db.end();

  // Fund the salary account in the fake bank feed.
  await request.post(`${FAKE_PROVIDER_URL}/__admin/bank-feed/credits`, {
    data: { amount_kobo: 100_000_000 },
  });

  await page.goto('/cycles');
  await page.getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByText(/Cycle created|Cycle already exists/)).toBeVisible();

  // One deterministic scheduler + executor tick instead of waiting for timers.
  execSync('node ../worker/dist/main.js --once', {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL,
      FAKE_PROVIDER_URL,
      FIELD_ENCRYPTION_KEY: 'e2e-field-encryption-key',
      REDIS_URL: 'redis://localhost:6379',
    },
    stdio: 'inherit',
  });

  await page.reload();
  await expect(page.getByText('completed', { exact: true })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloadPromise;
  const csv = readFileSync((await download.path())!, 'utf8');

  expect(csv).toContain('transaction_id,posted_at,cycle_id,kind,account_code,amount_kobo');
  const amounts = csv
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => BigInt(line.split(',')[5]!));
  expect(amounts.length).toBeGreaterThan(0);
  expect(amounts.reduce((sum, amount) => sum + amount, 0n)).toBe(0n);
});
