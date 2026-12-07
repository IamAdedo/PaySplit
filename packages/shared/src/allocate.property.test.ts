import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { allocate } from './index';
import type { Rule } from './index';

const feeFree = (): number => 0;
const feeFlat = (): number => 100;
const feePercent = (amountKobo: number): number => Math.floor(amountKobo / 100);

const feeArb = fc.constantFrom(feeFree, feeFlat, feePercent);
const flatFeeArb = fc.constantFrom(feeFree, feeFlat);

const ruleSpecArb = fc.oneof(
  fc.record({
    kind: fc.constant('percent' as const),
    value: fc.integer({ min: 0, max: 10_000 }),
    priority: fc.integer({ min: 1, max: 5 }),
    onShortfall: fc.constantFrom('reduce' as const, 'skip' as const),
  }),
  fc.record({
    kind: fc.constant('fixed' as const),
    value: fc.integer({ min: 0, max: 100_000_000 }),
    priority: fc.integer({ min: 1, max: 5 }),
    onShortfall: fc.constantFrom('reduce' as const, 'skip' as const),
  }),
);

const rulesArb = fc.array(ruleSpecArb, { maxLength: 8 }).map((specs) =>
  specs.map((spec, index): Rule => ({
    ...spec,
    id: `rule-${index}`,
    destinationId: `dest-${index}`,
    createdAt: `2026-01-01T00:00:${String(index).padStart(2, '0')}.000Z`,
  })),
);

const reduceRulesArb = rulesArb.map((rules) =>
  rules.map((rule) => ({ ...rule, onShortfall: 'reduce' as const })),
);

const incomeArb = fc.integer({ min: 0, max: 1_000_000_000 });
const keepMinimumArb = fc.integer({ min: 0, max: 500_000_000 });
const debitFeeArb = fc.integer({ min: 0, max: 100_000 });
const minPayoutArb = fc.constantFrom(1, 100, 10_000);

function rotate<T>(items: readonly T[], by: number): T[] {
  if (items.length === 0) return [];
  const offset = by % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

describe('allocate properties', () => {
  it('respects the core financial invariants', () => {
    fc.assert(
      fc.property(
        rulesArb,
        incomeArb,
        keepMinimumArb,
        debitFeeArb,
        minPayoutArb,
        feeArb,
        (rules, incomeKobo, keepMinimumKobo, debitFeeKobo, minPayoutKobo, feeFor) => {
          const output = allocate({
            incomeKobo,
            rules,
            keepMinimumKobo,
            feeFor,
            debitFeeKobo,
            minPayoutKobo,
          });

          expect(output.lines).toHaveLength(rules.length);
          for (const line of output.lines) {
            expect(line.payoutKobo).toBeGreaterThanOrEqual(0);
            expect(line.payoutKobo).toBeLessThanOrEqual(line.desiredKobo);
            if (line.status === 'full') {
              expect(line.payoutKobo).toBe(line.desiredKobo);
            }
            if (line.status === 'skipped') {
              expect(line.payoutKobo).toBe(0);
              expect(line.feeKobo).toBe(0);
            }
          }

          expect(output.totalPayoutKobo).toBe(
            output.lines.reduce((total, line) => total + line.payoutKobo, 0),
          );
          expect(output.totalFeesKobo).toBe(
            output.lines.reduce((total, line) => total + line.feeKobo, 0),
          );
          expect(output.totalDebitKobo).toBe(
            output.totalPayoutKobo +
              output.totalFeesKobo +
              (output.totalPayoutKobo > 0 ? debitFeeKobo : 0),
          );
          expect(output.remainderKobo).toBe(incomeKobo - output.totalDebitKobo);

          if (output.totalPayoutKobo > 0) {
            expect(output.totalDebitKobo).toBeLessThanOrEqual(incomeKobo - keepMinimumKobo);
          }
        },
      ),
    );
  });

  it('is deterministic and independent of rule input order', () => {
    fc.assert(
      fc.property(
        rulesArb,
        incomeArb,
        keepMinimumArb,
        fc.nat({ max: 7 }),
        (rules, incomeKobo, keepMinimumKobo, rotation) => {
          const input = {
            incomeKobo,
            rules,
            keepMinimumKobo,
            feeFor: feeFree,
            debitFeeKobo: 0,
            minPayoutKobo: 10_000,
          };
          const first = allocate(input);
          expect(allocate(input)).toEqual(first);
          expect(allocate({ ...input, rules: rotate(rules, rotation) })).toEqual(first);
        },
      ),
    );
  });

  it('never funds a lower-priority rule while a higher-priority reduce rule is short', () => {
    fc.assert(
      fc.property(
        reduceRulesArb,
        incomeArb,
        keepMinimumArb,
        minPayoutArb,
        (rules, incomeKobo, keepMinimumKobo, minPayoutKobo) => {
          const output = allocate({
            incomeKobo,
            rules,
            keepMinimumKobo,
            feeFor: feeFree,
            debitFeeKobo: 0,
            minPayoutKobo,
          });

          for (let i = 0; i < output.lines.length; i += 1) {
            const line = output.lines[i]!;
            if (line.status !== 'reduced' || line.payoutKobo < minPayoutKobo) continue;
            for (let j = i + 1; j < output.lines.length; j += 1) {
              expect(output.lines[j]!.payoutKobo).toBe(0);
            }
          }
        },
      ),
    );
  });

  it('never decreases a rule payout when income increases (all-reduce plans)', () => {
    fc.assert(
      fc.property(
        reduceRulesArb,
        incomeArb,
        incomeArb,
        keepMinimumArb,
        minPayoutArb,
        flatFeeArb,
        (rules, firstIncome, secondIncome, keepMinimumKobo, minPayoutKobo, feeFor) => {
          const [low, high] =
            firstIncome <= secondIncome ? [firstIncome, secondIncome] : [secondIncome, firstIncome];
          const base = { rules, keepMinimumKobo, feeFor, debitFeeKobo: 0, minPayoutKobo };

          const lowOutput = allocate({ ...base, incomeKobo: low });
          const highOutput = allocate({ ...base, incomeKobo: high });

          const before = new Map(lowOutput.lines.map((line) => [line.ruleId, line.payoutKobo]));
          for (const line of highOutput.lines) {
            expect(line.payoutKobo).toBeGreaterThanOrEqual(before.get(line.ruleId)!);
          }
        },
      ),
    );
  });
});
