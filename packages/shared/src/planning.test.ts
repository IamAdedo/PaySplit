import { describe, expect, it } from 'vitest';

import {
  adminLoginSchema,
  adminSalaryPayinSchema,
  destinationCreateSchema,
  incomeEventConfirmSchema,
  killSwitchSchema,
  planPreviewSchema,
  planUpsertSchema,
  runNowSchema,
} from './index';

describe('planning schemas', () => {
  const validPlan = {
    paydayDay: 25,
    windowDays: 3,
    expectedKobo: 60_000_000,
    keepMinimumKobo: 0,
    cancelWindowMinutes: 30,
    rules: [
      {
        destinationId: '0197c9be-0000-7000-8000-000000000001',
        kind: 'percent',
        value: 1000,
        priority: 1,
      },
      {
        destinationId: '0197c9be-0000-7000-8000-000000000002',
        kind: 'fixed',
        value: 10_000_000,
        priority: 2,
      },
    ],
  };

  it('accepts a valid destination payload', () => {
    expect(
      destinationCreateSchema.safeParse({
        kind: 'person',
        label: 'Mother',
        bankCode: '058',
        accountNumber: '0123456789',
      }).success,
    ).toBe(true);
    expect(
      destinationCreateSchema.safeParse({
        kind: 'wallet',
        label: 'Mother',
        bankCode: '058',
        accountNumber: '0123456789',
      }).success,
    ).toBe(false);
  });

  it('accepts a valid plan payload and defaults onShortfall', () => {
    const parsed = planUpsertSchema.safeParse(validPlan);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.rules[0]?.onShortfall).toBe('reduce');
    }
  });

  it('rejects more than 10 rules', () => {
    const rules = Array.from({ length: 11 }, (_, index) => ({
      destinationId: `dest-${index}`,
      kind: 'fixed' as const,
      value: 1,
      priority: index + 1,
    }));
    expect(planUpsertSchema.safeParse({ ...validPlan, rules }).success).toBe(false);
  });

  it('rejects invalid plan fields', () => {
    expect(planUpsertSchema.safeParse({ ...validPlan, paydayDay: 0 }).success).toBe(false);
    expect(planUpsertSchema.safeParse({ ...validPlan, paydayDay: 32 }).success).toBe(false);
    expect(planUpsertSchema.safeParse({ ...validPlan, windowDays: 8 }).success).toBe(false);
    expect(planUpsertSchema.safeParse({ ...validPlan, expectedKobo: -1 }).success).toBe(false);
    expect(planUpsertSchema.safeParse({ ...validPlan, expectedKobo: 1.5 }).success).toBe(false);
    expect(planUpsertSchema.safeParse({ ...validPlan, cancelWindowMinutes: 1441 }).success).toBe(
      false,
    );
    expect(
      planUpsertSchema.safeParse({
        ...validPlan,
        rules: [{ destinationId: 'd', kind: 'fixed', value: 1, priority: 0 }],
      }).success,
    ).toBe(false);
    expect(
      planUpsertSchema.safeParse({
        ...validPlan,
        rules: [{ destinationId: 'd', kind: 'fixed', value: 1, priority: 11 }],
      }).success,
    ).toBe(false);
  });

  it('validates preview income', () => {
    expect(planPreviewSchema.safeParse({ incomeKobo: 0 }).success).toBe(true);
    expect(planPreviewSchema.safeParse({ incomeKobo: -1 }).success).toBe(false);
    expect(planPreviewSchema.safeParse({ incomeKobo: 1.5 }).success).toBe(false);
  });

  it('validates the run-now payload', () => {
    expect(runNowSchema.safeParse({}).success).toBe(true);
    expect(runNowSchema.safeParse({ incomeKobo: 60_000_000 }).success).toBe(true);
    expect(runNowSchema.safeParse({ incomeKobo: -1 }).success).toBe(false);
    expect(runNowSchema.safeParse({ incomeKobo: 1.5 }).success).toBe(false);
  });

  it('validates admin login and kill-switch payloads', () => {
    expect(
      adminLoginSchema.safeParse({ email: 'admin@example.test', password: 'x', totp: '123456' })
        .success,
    ).toBe(true);
    expect(
      adminLoginSchema.safeParse({ email: 'admin@example.test', password: 'x', totp: '12345' })
        .success,
    ).toBe(false);
    expect(killSwitchSchema.safeParse({ enabled: true }).success).toBe(true);
    expect(killSwitchSchema.safeParse({ enabled: 'yes' }).success).toBe(false);
    expect(incomeEventConfirmSchema.safeParse({}).success).toBe(true);
    expect(incomeEventConfirmSchema.safeParse({ payerFingerprint: 'acme corp' }).success).toBe(
      true,
    );
    expect(incomeEventConfirmSchema.safeParse({ payerFingerprint: '' }).success).toBe(false);
    expect(
      adminSalaryPayinSchema.safeParse({
        userId: '0197c9be-0000-7000-8000-000000000001',
        amountKobo: 60_000_000,
      }).success,
    ).toBe(true);
    expect(
      adminSalaryPayinSchema.safeParse({ userId: 'not-a-uuid', amountKobo: 60_000_000 }).success,
    ).toBe(false);
    expect(
      adminSalaryPayinSchema.safeParse({
        userId: '0197c9be-0000-7000-8000-000000000001',
        amountKobo: 0,
      }).success,
    ).toBe(false);
  });
});
