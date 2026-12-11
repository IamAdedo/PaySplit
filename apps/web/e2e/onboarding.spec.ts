import { expect, test } from '@playwright/test';

import { onboard } from './support';

test('onboarding: signup, OTP, KYC, bank link and mandate', async ({ page, request }) => {
  const { email } = await onboard(page, request);
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(email.split('@')[0] ?? email);
});
