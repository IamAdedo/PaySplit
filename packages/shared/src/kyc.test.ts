import { describe, expect, it } from 'vitest';

import { kycVerifySchema, nameSimilarity } from './index';

describe('kycVerifySchema', () => {
  it('accepts two 11-digit identifiers', () => {
    expect(kycVerifySchema.safeParse({ bvn: '12345678901', nin: '10987654321' }).success).toBe(
      true,
    );
  });

  it('rejects missing, short or non-numeric identifiers', () => {
    expect(kycVerifySchema.safeParse({ bvn: '123', nin: '10987654321' }).success).toBe(false);
    expect(kycVerifySchema.safeParse({ bvn: '12345678901', nin: 'abcdefghijk' }).success).toBe(
      false,
    );
    expect(kycVerifySchema.safeParse({ bvn: '12345678901' }).success).toBe(false);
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
