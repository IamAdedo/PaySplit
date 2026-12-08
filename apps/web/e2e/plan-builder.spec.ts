import { test } from '@playwright/test';

import { createPlan, onboard } from './support';

test('rules builder: destination, live preview, save and activate', async ({ page, request }) => {
  await onboard(page, request);
  await createPlan(page);
});
