import { expect, test } from '@playwright/test';

import { onboard } from './support';

test('rules builder: destination, live preview, save and activate', async ({ page, request }) => {
  await onboard(page, request);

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
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.getByLabel('Destination').selectOption({ label: 'Mother' });
  await page.getByLabel('Rule type').selectOption('fixed');
  await page.getByLabel('Rule value').fill('100000');

  await expect(page.getByText('Total debit')).toBeVisible();
  await expect(page.getByText('₦100,000.00', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByText('Saved plan version 1')).toBeVisible();

  await page.getByRole('button', { name: 'Activate plan' }).click();
  await expect(page.getByText('Plan activated')).toBeVisible();
});
