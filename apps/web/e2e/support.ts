import { expect } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';

const FAKE_PROVIDER_URL = 'http://127.0.0.1:4010';
const API_URL = 'http://localhost:4000/v1';

/** Runs the full onboarding journey and leaves the browser on the dashboard. */
export async function onboard(page: Page, request: APIRequestContext): Promise<{ email: string }> {
  const unique = Date.now();
  const email = `e2e-${unique}@example.test`;
  // Unique per run: the phone is stored on the user and must not collide with earlier runs.
  const phone = `80${String(unique).slice(-8)}`;

  await page.goto('/signup');
  await page.getByLabel('First Name').fill('Sola');
  await page.getByLabel('Last Name').fill('Adeyemi');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page).toHaveURL(/\/verify-email/);

  const messagesResponse = await request.get(`${FAKE_PROVIDER_URL}/__admin/messages`);
  const messages = (await messagesResponse.json()) as {
    data: Array<{ channel: string; to: string; body: string }>;
  };
  const emailMessage = messages.data
    .filter((message) => message.channel === 'email' && message.to === email)
    .at(-1);
  expect(emailMessage).toBeTruthy();
  const code = /(?:>|^)(\d{6})(?:<|$)/m.exec(emailMessage!.body)?.[1];
  expect(code).toBeTruthy();

  await page.getByLabel('Verification code digit 1').click();
  await page.keyboard.type(code!);
  await page.getByRole('button', { name: 'Verify email' }).click();
  await expect(page).toHaveURL(/\/set-password/);

  await page.getByLabel('Password', { exact: true }).fill('Correct-horse-battery1!');
  await page.getByLabel('Confirm Password').fill('Correct-horse-battery1!');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page).toHaveURL(/\/welcome/);

  await page.getByRole('button', { name: 'Continue to KYC' }).click();
  await expect(page).toHaveURL(/\/kyc/);

  await page.getByLabel('Mobile Phone Number').fill(phone);
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByPlaceholder('e.g., 22234918239').fill('12345678901');
  await page.getByRole('button', { name: 'Verify BVN' }).click();

  await page.getByRole('button', { name: 'Take shot' }).click();
  await page.getByRole('button', { name: 'Continue to Setup Checklist' }).click();

  await expect(page.getByRole('heading', { name: 'Link your salary account' })).toBeVisible();
  await page.getByRole('combobox').selectOption('058');
  await page.getByPlaceholder('Account number (10 digits)').fill('0123456789');
  await page.getByRole('button', { name: 'Resolve account' }).click();
  await expect(page.getByText('SALARIED SOLA')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm account' }).click();

  await expect(page.getByRole('heading', { name: 'Authorize your direct debit' })).toBeVisible();
  await page.getByPlaceholder('Address line').fill('1 Main St');
  await page.getByPlaceholder('City').fill('Lagos');
  await page.getByPlaceholder('State').fill('Lagos');
  await page.getByRole('button', { name: 'Start authorization' }).click();
  await expect(page.getByText('Complete the authorization with your bank:')).toBeVisible();

  await request.post(`${FAKE_PROVIDER_URL}/__admin/scenario`, {
    data: { mandate: { status: 'active' } },
  });
  await page.getByRole('button', { name: 'I have authorized it' }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  await seedStepUp(page, request, email);

  return { email };
}

/**
 * Seeds a step-up token so the E2E journeys can exercise sensitive actions.
 * The token is obtained through the real OTP flow (read from the fake inbox).
 */
async function seedStepUp(page: Page, request: APIRequestContext, email: string): Promise<void> {
  const accessToken = await page.evaluate(() => {
    const raw = window.localStorage.getItem('paysplit.tokens');
    return raw ? (JSON.parse(raw) as { accessToken: string }).accessToken : '';
  });
  const headers = { authorization: `Bearer ${accessToken}` };

  await request.post(`${API_URL}/auth/step-up/request`, { headers });

  const messagesResponse = await request.get(`${FAKE_PROVIDER_URL}/__admin/messages`);
  const messages = (await messagesResponse.json()) as {
    data: Array<{ channel: string; to: string; body: string }>;
  };
  const emailMessage = messages.data
    .filter((message) => message.channel === 'email' && message.to === email)
    .at(-1);
  const code = /(?:>|^)(\d{6})(?:<|$)/m.exec(emailMessage?.body ?? '')?.[1];

  const verified = await request.post(`${API_URL}/auth/step-up/verify`, {
    headers,
    data: { code },
  });
  const body = (await verified.json()) as { data: { stepUpToken: string } };
  await page.evaluate(
    (token) => window.localStorage.setItem('paysplit.stepUp', token),
    body.data.stepUpToken,
  );
}

/** Creates a confirmed destination and an activated plan through the UI. */
export async function createPlan(page: Page): Promise<void> {
  // The v1 bank-destination form was retired with the v2 money screens, so the
  // legacy destination the v1 plan builder still needs is seeded through the API.
  const { accessToken, stepUpToken } = await page.evaluate(() => ({
    accessToken: (
      JSON.parse(window.localStorage.getItem('paysplit.tokens') ?? '{}') as {
        accessToken?: string;
      }
    ).accessToken,
    stepUpToken: window.localStorage.getItem('paysplit.stepUp') ?? '',
  }));
  const headers = {
    authorization: `Bearer ${accessToken ?? ''}`,
    'x-step-up-token': stepUpToken,
  };
  const created = await page.request.post(`${API_URL}/destinations`, {
    headers,
    data: { kind: 'person', label: 'Mother', bankCode: '058', accountNumber: '0123456789' },
  });
  const { data } = (await created.json()) as { data: { id: string } };
  await page.request.post(`${API_URL}/destinations/${data.id}/confirm`, { headers });

  await page.goto('/plan');
  await page.getByLabel('Payday (day of month)').fill(String(new Date().getDate()));
  await page.getByLabel('Cancel window (minutes)').fill('0');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.getByLabel('Destination').selectOption({ label: 'Mother' });
  await page.getByLabel('Rule type').selectOption('fixed');
  await page.getByLabel('Rule value').fill('100000');

  await expect(page.getByText('Total debit')).toBeVisible();
  await expect(page.getByText('₦100,000.00', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByText(/Saved plan version/)).toBeVisible();
  await page.getByRole('button', { name: 'Activate plan' }).click();
  await expect(page.getByText('Plan activated')).toBeVisible();
}
