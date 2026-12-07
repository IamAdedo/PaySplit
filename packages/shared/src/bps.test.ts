import { describe, expect, it } from 'vitest';

import {
  applyBps,
  assertBps,
  bpsToPercent,
  BPS_DENOMINATOR,
  formatBps,
  isBps,
  MoneyError,
  percentToBps,
} from './index';

describe('isBps', () => {
  it('accepts integers from 0 to 10000 inclusive', () => {
    expect(isBps(0)).toBe(true);
    expect(isBps(1000)).toBe(true);
    expect(isBps(BPS_DENOMINATOR)).toBe(true);
  });

  it('rejects out-of-range, fractional and non-number values', () => {
    expect(isBps(-1)).toBe(false);
    expect(isBps(10_001)).toBe(false);
    expect(isBps(10.5)).toBe(false);
    expect(isBps(NaN)).toBe(false);
    expect(isBps('1000')).toBe(false);
  });
});

describe('assertBps', () => {
  it('returns for a valid value and throws otherwise', () => {
    expect(() => assertBps(1000)).not.toThrow();
    expect(() => assertBps(10_001, 'percent rule')).toThrow(MoneyError);
    expect(() => assertBps(10_001, 'percent rule')).toThrow(/percent rule/);
    expect(() => assertBps(-1)).toThrow(/bps/);
  });
});

describe('applyBps', () => {
  it('computes floor(amount * bps / 10000)', () => {
    expect(applyBps(60_000_000, 1000)).toBe(6_000_000);
    expect(applyBps(99, 1050)).toBe(10);
    expect(applyBps(1, 9999)).toBe(0);
    expect(applyBps(0, 1000)).toBe(0);
    expect(applyBps(60_000_000, 0)).toBe(0);
    expect(applyBps(60_000_000, BPS_DENOMINATOR)).toBe(60_000_000);
  });

  it('is exact for amounts beyond the float multiplication range', () => {
    const amount = Number.MAX_SAFE_INTEGER;
    const bps = 9999;
    const expected = Number((BigInt(amount) * BigInt(bps)) / BigInt(BPS_DENOMINATOR));
    expect(applyBps(amount, bps)).toBe(expected);
  });

  it('rejects negative amounts, non-integers and invalid bps', () => {
    expect(() => applyBps(-1, 1000)).toThrow(MoneyError);
    expect(() => applyBps(1.5, 1000)).toThrow(MoneyError);
    expect(() => applyBps(1000, 10.5)).toThrow(MoneyError);
    expect(() => applyBps(1000, 10_001)).toThrow(MoneyError);
  });
});

describe('percentToBps', () => {
  it('converts percentages with up to two decimals to basis points', () => {
    expect(percentToBps(0)).toBe(0);
    expect(percentToBps(10)).toBe(1000);
    expect(percentToBps(10.5)).toBe(1050);
    expect(percentToBps(10.25)).toBe(1025);
    expect(percentToBps(0.01)).toBe(1);
    expect(percentToBps(100)).toBe(10_000);
  });

  it('rejects out-of-range, over-precise and non-finite values', () => {
    expect(() => percentToBps(-1)).toThrow(MoneyError);
    expect(() => percentToBps(100.01)).toThrow(MoneyError);
    expect(() => percentToBps(10.555)).toThrow(MoneyError);
    expect(() => percentToBps(NaN)).toThrow(MoneyError);
  });
});

describe('bpsToPercent', () => {
  it('converts basis points to a percentage for display', () => {
    expect(bpsToPercent(0)).toBe(0);
    expect(bpsToPercent(1000)).toBe(10);
    expect(bpsToPercent(1050)).toBe(10.5);
    expect(bpsToPercent(1)).toBe(0.01);
  });

  it('rejects invalid bps', () => {
    expect(() => bpsToPercent(10.5)).toThrow(MoneyError);
  });
});

describe('formatBps', () => {
  it('formats basis points as a fixed two-decimal percentage', () => {
    expect(formatBps(0)).toBe('0.00%');
    expect(formatBps(1)).toBe('0.01%');
    expect(formatBps(1000)).toBe('10.00%');
    expect(formatBps(1050)).toBe('10.50%');
    expect(formatBps(BPS_DENOMINATOR)).toBe('100.00%');
  });

  it('rejects invalid bps', () => {
    expect(() => formatBps(10.5)).toThrow(MoneyError);
  });
});
