import { describe, expect, it } from 'vitest';

import {
  addKobo,
  assertKobo,
  formatKobo,
  isKobo,
  koboToNaira,
  MoneyError,
  nairaToKobo,
  subKobo,
  sumKobo,
} from './index';

describe('isKobo', () => {
  it('accepts safe integers, including zero and signed amounts', () => {
    expect(isKobo(0)).toBe(true);
    expect(isKobo(100)).toBe(true);
    expect(isKobo(-100)).toBe(true);
    expect(isKobo(Number.MAX_SAFE_INTEGER)).toBe(true);
    expect(isKobo(Number.MIN_SAFE_INTEGER)).toBe(true);
  });

  it('rejects non-integers, non-finite numbers, unsafe integers and non-numbers', () => {
    expect(isKobo(1.5)).toBe(false);
    expect(isKobo(NaN)).toBe(false);
    expect(isKobo(Infinity)).toBe(false);
    expect(isKobo(-Infinity)).toBe(false);
    expect(isKobo(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
    expect(isKobo('100')).toBe(false);
    expect(isKobo(null)).toBe(false);
    expect(isKobo(undefined)).toBe(false);
    expect(isKobo(100n)).toBe(false);
  });
});

describe('assertKobo', () => {
  it('returns for a valid amount', () => {
    expect(() => assertKobo(100)).not.toThrow();
  });

  it('throws a MoneyError naming the invalid value and label', () => {
    expect(() => assertKobo(1.5, 'payout')).toThrow(MoneyError);
    expect(() => assertKobo(1.5, 'payout')).toThrow(/payout/);
    expect(() => assertKobo(NaN)).toThrow(/amount/);
  });
});

describe('nairaToKobo', () => {
  it('converts whole and two-decimal naira amounts exactly', () => {
    expect(nairaToKobo(0)).toBe(0);
    expect(nairaToKobo(600_000)).toBe(60_000_000);
    expect(nairaToKobo(1234.56)).toBe(123_456);
    expect(nairaToKobo(0.01)).toBe(1);
    expect(nairaToKobo(-50.25)).toBe(-5025);
  });

  it('rejects non-finite values and amounts with more than two decimals', () => {
    expect(() => nairaToKobo(NaN)).toThrow(MoneyError);
    expect(() => nairaToKobo(Infinity)).toThrow(MoneyError);
    expect(() => nairaToKobo(1.234)).toThrow(MoneyError);
  });
});

describe('koboToNaira', () => {
  it('converts kobo to naira for display', () => {
    expect(koboToNaira(0)).toBe(0);
    expect(koboToNaira(60_000_000)).toBe(600_000);
    expect(koboToNaira(123_456)).toBe(1234.56);
    expect(koboToNaira(-123_456)).toBe(-1234.56);
    expect(koboToNaira(1)).toBe(0.01);
  });

  it('rejects non-integer kobo', () => {
    expect(() => koboToNaira(1.5)).toThrow(MoneyError);
  });
});

describe('formatKobo', () => {
  it('formats zero', () => {
    expect(formatKobo(0)).toBe('₦0.00');
  });

  it('formats positive amounts with thousands separators and two decimals', () => {
    expect(formatKobo(100)).toBe('₦1.00');
    expect(formatKobo(123_456)).toBe('₦1,234.56');
    expect(formatKobo(60_000_000)).toBe('₦600,000.00');
    expect(formatKobo(123_456_789_012)).toBe('₦1,234,567,890.12');
  });

  it('formats negative amounts with a leading sign', () => {
    expect(formatKobo(-123_456)).toBe('-₦1,234.56');
  });

  it('rejects invalid amounts', () => {
    expect(() => formatKobo(1.5)).toThrow(MoneyError);
  });
});

describe('addKobo / subKobo / sumKobo', () => {
  it('adds and subtracts signed amounts', () => {
    expect(addKobo(1, 2)).toBe(3);
    expect(addKobo(-5, 3)).toBe(-2);
    expect(subKobo(5, 3)).toBe(2);
    expect(subKobo(3, 5)).toBe(-2);
  });

  it('throws on unsafe results or invalid inputs', () => {
    expect(() => addKobo(Number.MAX_SAFE_INTEGER, 1)).toThrow(MoneyError);
    expect(() => subKobo(Number.MIN_SAFE_INTEGER, 1)).toThrow(MoneyError);
    expect(() => addKobo(1.5, 2)).toThrow(MoneyError);
    expect(() => subKobo(2, NaN)).toThrow(MoneyError);
  });

  it('sums an empty list to zero and a list of amounts to their total', () => {
    expect(sumKobo([])).toBe(0);
    expect(sumKobo([1, 2, 3])).toBe(6);
    expect(sumKobo([100, -40])).toBe(60);
  });

  it('throws when the running total overflows', () => {
    expect(() => sumKobo([Number.MAX_SAFE_INTEGER, 1])).toThrow(MoneyError);
  });
});
