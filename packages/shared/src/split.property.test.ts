import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { allocateSplit } from './index';
import type { SplitRule } from './index';

const ruleArb = fc
  .record({
    kind: fc.constantFrom('fixed' as const, 'percent' as const),
    value: fc.integer({ min: 0, max: 10_000 }),
    priority: fc.integer({ min: 1, max: 10 }),
  })
  .map((spec, index): SplitRule => ({
    id: `rule-${index}`,
    destinationId: `dest-${index}`,
    destinationType: index % 2 === 0 ? 'wallet' : 'beneficiary',
    kind: spec.kind,
    value: spec.kind === 'fixed' ? spec.value * 1000 : spec.value,
    priority: spec.priority,
    createdAt: `2026-01-01T00:00:${String(index).padStart(2, '0')}.000Z`,
  }));

const rulesArb = fc.array(ruleArb, { maxLength: 10 });
const salaryArb = fc.integer({ min: 0, max: 1_000_000_000 });

describe('allocateSplit properties', () => {
  it('never allocates more than available and always reconciles', () => {
    fc.assert(
      fc.property(salaryArb, rulesArb, (salaryKobo, rules) => {
        const output = allocateSplit({ salaryKobo, rules });

        expect(output.totalAllocatedKobo).toBe(
          output.lines.reduce((total, line) => total + line.allocatedKobo, 0),
        );
        expect(output.totalAllocatedKobo).toBeLessThanOrEqual(salaryKobo);
        expect(output.totalAllocatedKobo + output.remainderKobo).toBe(salaryKobo);

        for (const line of output.lines) {
          expect(line.allocatedKobo).toBeGreaterThanOrEqual(0);
          expect(line.allocatedKobo).toBeLessThanOrEqual(line.requestedKobo);
          if (line.status === 'success') {
            expect(line.allocatedKobo).toBe(line.requestedKobo);
          } else {
            expect(line.allocatedKobo).toBe(0);
            expect(line.requestedKobo).toBeGreaterThan(line.availableKobo);
          }
        }
      }),
    );
  });

  it('computes percentage requests with exact integer arithmetic', () => {
    fc.assert(
      fc.property(salaryArb, fc.integer({ min: 0, max: 10_000 }), (salaryKobo, bps) => {
        const output = allocateSplit({
          salaryKobo,
          rules: [
            {
              id: 'pct',
              destinationId: 'dest',
              destinationType: 'wallet',
              kind: 'percent',
              value: bps,
              priority: 1,
              createdAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        });
        const expected = Number((BigInt(salaryKobo) * BigInt(bps)) / 10_000n);
        expect(output.lines[0]?.requestedKobo).toBe(expected);
      }),
    );
  });

  it('is deterministic', () => {
    fc.assert(
      fc.property(salaryArb, rulesArb, (salaryKobo, rules) => {
        expect(allocateSplit({ salaryKobo, rules })).toEqual(allocateSplit({ salaryKobo, rules }));
      }),
    );
  });
});
