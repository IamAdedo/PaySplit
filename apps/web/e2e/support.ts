import { expect } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';

const FAKE_PROVIDER_URL = 'http://127.0.0.1:4010';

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

  await page.getByLabel('6-digit code').fill(code!);
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(page).toHaveURL(/\/onboarding/);

  await page.getByPlaceholder('BVN (11 digits)').fill('12345678901');
  await page.getByPlaceholder('NIN (11 digits)').fill('10987654321');
  await page.getByRole('button', { name: 'Verify identity' }).click();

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

  return { email };
}
