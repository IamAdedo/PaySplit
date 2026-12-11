import { z } from 'zod';

import { phoneSchema } from './auth';

export const settingsUpdateSchema = z.object({
  phone: phoneSchema.optional(),
  /** Day of month the salary usually arrives (1-31); informational only. */
  expectedSalaryDay: z.number().int().min(1).max(31).optional(),
  notifications: z
    .object({
      email: z.boolean().optional(),
      inApp: z.boolean().optional(),
    })
    .optional(),
});

export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
