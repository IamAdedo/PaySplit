import { describe, expect, it } from 'vitest';

import { kycLivenessSchema, kycVerifySchema, nameSimilarity } from './index';

describe('kycVerifySchema', () => {
  it('accepts one 11-digit identifier of either type', () => {
    expect(
      kycVerifySchema.safeParse({ identifierType: 'bvn', identifier: '12345678901' }).success,
    ).toBe(true);
    expect(
      kycVerifySchema.safeParse({ identifierType: 'nin', identifier: '10987654321' }).success,
    ).toBe(true);
  });

  it('rejects unknown types, short or non-numeric identifiers', () => {
    expect(
      kycVerifySchema.safeParse({ identifierType: 'passport', identifier: '12345678901' }).success,
    ).toBe(false);
    expect(kycVerifySchema.safeParse({ identifierType: 'bvn', identifier: '123' }).success).toBe(
      false,
    );
    expect(
      kycVerifySchema.safeParse({ identifierType: 'bvn', identifier: 'abcdefghijk' }).success,
    ).toBe(false);
    expect(kycVerifySchema.safeParse({ identifierType: 'bvn' }).success).toBe(false);
    expect(kycLivenessSchema.safeParse({ reference: 'kyc_1' }).success).toBe(true);
    expect(kycLivenessSchema.safeParse({ reference: '' }).success).toBe(false);
  });
});

describe('nameSimilarity', () => {
  it('scores identical names at 1', () => {
    expect(nameSimilarity('Salaried Sola', 'SALARIED SOLA')).toBe(1);
  });

  it('ignores order, punctuation and digits', () => {
    expect(nameSimilarity('Sola, Salaried', 'salaried sola')).toBe(1);
    expect(nameSimilarity('Sola123 Salaried', 'Salaried Sola')).toBe(1);
  });

  it('scores partial overlaps by token coverage', () => {
    expect(nameSimilarity('Salaried Sola', 'Salaried Sola Johnson')).toBeCloseTo(2 / 3);
    expect(nameSimilarity('Salaried Sola', 'Sola')).toBe(0.5);
  });

  it('scores disjoint names at 0', () => {
    expect(nameSimilarity('John Doe', 'Salaried Sola')).toBe(0);
  });

  it('scores empty names at 0', () => {
    expect(nameSimilarity('', 'Salaried Sola')).toBe(0);
    expect(nameSimilarity('Salaried Sola', '')).toBe(0);
    expect(nameSimilarity('!!!', '???')).toBe(0);
  });
});
