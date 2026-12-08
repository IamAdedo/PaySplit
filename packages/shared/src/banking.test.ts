import { describe, expect, it } from 'vitest';

import { bankLinkCreateSchema, mandateCreateSchema } from './index';

describe('banking schemas', () => {
  it('accepts a valid bank link payload', () => {
    expect(
      bankLinkCreateSchema.safeParse({ bankCode: '058', accountNumber: '0123456789' }).success,
    ).toBe(true);
  });

  it('rejects malformed bank codes and account numbers', () => {
    expect(
      bankLinkCreateSchema.safeParse({ bankCode: '58', accountNumber: '0123456789' }).success,
    ).toBe(false);
    expect(bankLinkCreateSchema.safeParse({ bankCode: '058', accountNumber: '123' }).success).toBe(
      false,
    );
    expect(
      bankLinkCreateSchema.safeParse({ bankCode: '058', accountNumber: 'abcdefghij' }).success,
    ).toBe(false);
  });

  it('requires a complete address for mandate creation', () => {
    expect(
      mandateCreateSchema.safeParse({
        address: { line1: '1 Main St', city: 'Lagos', state: 'Lagos', country: 'NG' },
      }).success,
    ).toBe(true);
    expect(
      mandateCreateSchema.safeParse({
        address: { line1: '', city: 'Lagos', state: 'Lagos', country: 'NG' },
      }).success,
    ).toBe(false);
    expect(mandateCreateSchema.safeParse({}).success).toBe(false);
  });
});
