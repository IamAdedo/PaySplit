import { describe, expect, it } from 'vitest';

import { settingsUpdateSchema } from './index';

describe('settingsUpdateSchema', () => {
  it('accepts partial updates', () => {
    expect(settingsUpdateSchema.safeParse({}).success).toBe(true);
    expect(settingsUpdateSchema.safeParse({ phone: '+2348012345678' }).success).toBe(true);
    expect(settingsUpdateSchema.safeParse({ expectedSalaryDay: 25 }).success).toBe(true);
    expect(
      settingsUpdateSchema.safeParse({ notifications: { email: true, inApp: false } }).success,
    ).toBe(true);
  });

  it('rejects invalid values', () => {
    expect(settingsUpdateSchema.safeParse({ phone: 'abc' }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ expectedSalaryDay: 0 }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ expectedSalaryDay: 32 }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ expectedSalaryDay: 1.5 }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ notifications: { email: 'yes' } }).success).toBe(false);
  });
});
