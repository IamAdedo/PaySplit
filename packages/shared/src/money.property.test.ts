import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  addKobo,
  applyBps,
  BPS_DENOMINATOR,
  formatBps,
  formatKobo,
  koboToNaira,
  nairaToKobo,
  percentToBps,
  sumKobo,
} from './index';

const bpsArb = fc.integer({ min: 0, max: BPS_DENOMINATOR });
const koboArb = fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER });
const smallKoboArb = fc.integer({ min: -1_000_000_000, max: 1_000_000_000 });
const smallIntArb = fc.integer({ min: -1_000_000, max: 1_000_000 });

describe('money properties', () => {
  it('applyBps matches exact BigInt arithmetic', () => {
    fc.assert(
      fc.property(koboArb, bpsArb, (amount, bps) => {
        const expected = Number((BigInt(amount) * BigInt(bps)) / BigInt(BPS_DENOMINATOR));
        expect(applyBps(amount, bps)).toBe(expected);
      }),
    );
  });

  it('applyBps never allocates more than the amount', () => {
    fc.assert(
      fc.property(koboArb, bpsArb, (amount, bps) => {
        expect(applyBps(amount, bps)).toBeLessThanOrEqual(amount);
      }),
    );
  });

  it('applyBps is monotonic in the amount', () => {
    fc.assert(
      fc.property(koboArb, koboArb, bpsArb, (a, b, bps) => {
        const [small, large] = a <= b ? [a, b] : [b, a];
        expect(applyBps(small, bps)).toBeLessThanOrEqual(applyBps(large, bps));
      }),
    );
  });

  it('applyBps at 100% is the identity', () => {
    fc.assert(
      fc.property(koboArb, (amount) => {
        expect(applyBps(amount, BPS_DENOMINATOR)).toBe(amount);
      }),
    );
  });

  it('nairaToKobo round-trips koboToNaira for display-scale amounts', () => {
    fc.assert(
      fc.property(smallKoboArb, (kobo) => {
        expect(nairaToKobo(koboToNaira(kobo))).toBe(kobo);
      }),
    );
  });

  it('formatKobo output parses back to the original amount', () => {
    fc.assert(
      fc.property(smallKoboArb, (kobo) => {
        const plain = formatKobo(kobo).replace(/[₦,]/g, '');
        expect(nairaToKobo(Number(plain))).toBe(kobo);
      }),
    );
  });

  it('addKobo agrees with exact addition when the result is safe', () => {
    fc.assert(
      fc.property(smallIntArb, smallIntArb, (a, b) => {
        expect(addKobo(a, b)).toBe(a + b);
      }),
    );
  });

  it('sumKobo agrees with a plain fold', () => {
    fc.assert(
      fc.property(fc.array(smallIntArb, { maxLength: 50 }), (amounts) => {
        expect(sumKobo(amounts)).toBe(amounts.reduce((total, amount) => total + amount, 0));
      }),
    );
  });

  it('percentToBps round-trips formatBps for every valid bps value', () => {
    fc.assert(
      fc.property(bpsArb, (bps) => {
        expect(percentToBps(Number(formatBps(bps).replace('%', '')))).toBe(bps);
      }),
    );
  });
});
