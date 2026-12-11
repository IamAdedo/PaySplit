import { expect } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';

const FAKE_PROVIDER_URL = 'http://127.0.0.1:4010';
const API_URL = 'http://localhost:4000/v1';

/** Runs the full onboarding journey and leaves the browser on the dashboard. */
export async function onboard(page: Page, request: APIRequestContext): Promise<{ email: string }> {
  const unique = Date.now();
  const email = `e2e-${unique}@example.test`;
  const phone = `+2348${String(unique).slice(-9)}`;

  await page.goto('/signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Phone').fill(phone);
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/verify-otp/);

  const messagesResponse = await request.get(`${FAKE_PROVIDER_URL}/__admin/messages`);
  const messages = (await messagesResponse.json()) as {
    data: Array<{ channel: string; to: string; body: string }>;
  };
  const emailMessage = messages.data
    .filter((message) => message.channel === 'email' && message.to === email)
    .at(-1);
  expect(emailMessage).toBeTruthy();
  const code = /(\d{6})/.exec(emailMessage!.body)?.[1];
  expect(code).toBeTruthy();

  await page.getByLabel('Verification code').fill(code!);
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(page).toHaveURL(/\/onboarding/);

  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByPlaceholder('BVN (11 digits)').fill('12345678901');
  await expect(page.getByPlaceholder('BVN (11 digits)')).toHaveValue('12345678901');
  await page.getByRole('button', { name: 'Verify identity' }).click();
  await page.getByRole('button', { name: 'Complete liveness' }).click();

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
  const code = /(\d{6})/.exec(emailMessage?.body ?? '')?.[1];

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
  await page.goto('/destinations');
  await page.getByLabel('Destination type').selectOption('person');
  await page.getByPlaceholder('Label (e.g. Mother)').fill('Mother');
  await page.getByLabel('Bank', { exact: true }).selectOption('058');
  await page.getByPlaceholder('Account number (10 digits)').fill('0123456789');
  await page.getByRole('button', { name: 'Resolve account' }).click();
  await expect(page.getByText('SALARIED SOLA')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm destination' }).click();
  await expect(page.getByText('Destination confirmed')).toBeVisible();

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
