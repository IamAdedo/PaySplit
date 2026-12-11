import { describe, expect, it } from 'vitest';

import {
  beneficiaryCreateSchema,
  beneficiaryUpdateSchema,
  splitRuleCreateSchema,
  splitRuleUpdateSchema,
  walletCreateSchema,
  walletMoveSchema,
  walletUpdateSchema,
} from './index';

describe('wallet schemas', () => {
  it('accepts a valid wallet and rejects bad categories/amounts', () => {
    expect(
      walletCreateSchema.safeParse({
        name: 'Rent',
        category: 'rent',
        targetKobo: 12_000_000,
      }).success,
    ).toBe(true);
    expect(walletCreateSchema.safeParse({ name: '', category: 'rent' }).success).toBe(false);
    expect(walletCreateSchema.safeParse({ name: 'X', category: 'crypto' }).success).toBe(false);
    expect(
      walletCreateSchema.safeParse({ name: 'X', category: 'rent', targetKobo: 0 }).success,
    ).toBe(false);
    expect(walletUpdateSchema.safeParse({}).success).toBe(true);
    expect(walletMoveSchema.safeParse({ amountKobo: 5_000 }).success).toBe(true);
    expect(walletMoveSchema.safeParse({ amountKobo: 0 }).success).toBe(false);
    expect(walletMoveSchema.safeParse({ amountKobo: 1.5 }).success).toBe(false);
  });
});

describe('beneficiary schemas', () => {
  it('accepts a valid beneficiary and rejects malformed bank details', () => {
    expect(
      beneficiaryCreateSchema.safeParse({
        name: 'Mother',
        category: 'family',
        bankCode: '058',
        accountNumber: '0123456789',
      }).success,
    ).toBe(true);
    expect(
      beneficiaryCreateSchema.safeParse({
        name: 'Mother',
        category: 'family',
        bankCode: '58',
        accountNumber: '0123456789',
      }).success,
    ).toBe(false);
    expect(
      beneficiaryCreateSchema.safeParse({
        name: 'Mother',
        category: 'family',
        bankCode: '058',
        accountNumber: 'abc',
      }).success,
    ).toBe(false);
    expect(beneficiaryUpdateSchema.safeParse({ name: 'New' }).success).toBe(true);
  });
});

describe('split rule schemas', () => {
  it('accepts a valid rule and rejects invalid values/priorities', () => {
    const base = {
      name: 'Rent rule',
      destinationType: 'wallet' as const,
      destinationId: '0197c9be-0000-7000-8000-000000000001',
      kind: 'fixed' as const,
      value: 10_000,
      priority: 1,
    };
    expect(splitRuleCreateSchema.safeParse(base).success).toBe(true);
    expect(splitRuleCreateSchema.safeParse({ ...base, value: 0 }).success).toBe(false);
    expect(splitRuleCreateSchema.safeParse({ ...base, priority: 11 }).success).toBe(false);
    expect(splitRuleCreateSchema.safeParse({ ...base, destinationId: 'nope' }).success).toBe(false);
    expect(splitRuleCreateSchema.safeParse({ ...base, destinationType: 'bank' }).success).toBe(
      false,
    );
    expect(splitRuleUpdateSchema.safeParse({ priority: 3 }).success).toBe(true);
    expect(splitRuleUpdateSchema.safeParse({ value: -1 }).success).toBe(false);
  });
});
