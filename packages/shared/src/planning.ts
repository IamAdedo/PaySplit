import { z } from 'zod';

export const destinationCreateSchema = z.object({
  kind: z.enum(['person', 'savings']),
  label: z.string().min(1).max(50),
  bankCode: z.string().regex(/^\d{3}$/, 'bankCode must be 3 digits'),
  accountNumber: z.string().regex(/^\d{10}$/, 'accountNumber must be 10 digits'),
});

export type DestinationCreateInput = z.infer<typeof destinationCreateSchema>;

export const planRuleSchema = z.object({
  destinationId: z.uuid('invalid destination id'),
  kind: z.enum(['percent', 'fixed']),
  /** Basis points for percent rules, kobo for fixed rules. */
  value: z.number().int().min(0),
  priority: z.number().int().min(1).max(10),
  onShortfall: z.enum(['reduce', 'skip']).default('reduce'),
});

export type PlanRuleInput = z.infer<typeof planRuleSchema>;

export const planUpsertSchema = z.object({
  paydayDay: z.number().int().min(1).max(31),
  windowDays: z.number().int().min(1).max(7),
  expectedKobo: z.number().int().min(0),
  keepMinimumKobo: z.number().int().min(0),
  cancelWindowMinutes: z.number().int().min(0).max(1440),
  rules: z.array(planRuleSchema).max(10),
});

export type PlanUpsertInput = z.infer<typeof planUpsertSchema>;

export const planPreviewSchema = z.object({
  incomeKobo: z.number().int().min(0),
  keepMinimumKobo: z.number().int().min(0).optional(),
  rules: z.array(planRuleSchema).max(10).optional(),
});

export type PlanPreviewInput = z.infer<typeof planPreviewSchema>;

export const runNowSchema = z.object({
  incomeKobo: z.number().int().min(0).optional(),
});

export type RunNowInput = z.infer<typeof runNowSchema>;

export const adminLoginSchema = z.object({
  email: z.email('invalid email'),
  password: z.string().min(1, 'password is required'),
  totp: z.string().regex(/^\d{6}$/, 'totp must be 6 digits'),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export const killSwitchSchema = z.object({
  enabled: z.boolean(),
});

export type KillSwitchInput = z.infer<typeof killSwitchSchema>;

export const incomeEventConfirmSchema = z.object({
  payerFingerprint: z.string().min(1).optional(),
});

export type IncomeEventConfirmInput = z.infer<typeof incomeEventConfirmSchema>;

export const adminSalaryPayinSchema = z.object({
  userId: z.uuid('invalid user id'),
  amountKobo: z.number().int().positive(),
});

export type AdminSalaryPayinInput = z.infer<typeof adminSalaryPayinSchema>;
