import { describe, expect, it } from 'vitest';

import { allocate, MoneyError } from './index';
import type { AllocationInput, Rule } from './index';

let sequence = 0;

function rule(overrides: Partial<Rule> & Pick<Rule, 'id'>): Rule {
  sequence += 1;
  return {
    kind: 'fixed',
    value: 10_000,
    priority: 1,
    destinationId: `dest-${overrides.id}`,
    onShortfall: 'reduce',
    createdAt: `2026-01-01T00:00:${String(sequence).padStart(2, '0')}.000Z`,
    ...overrides,
  };
}

const noFee = (): number => 0;

function input(overrides: Partial<AllocationInput> = {}): AllocationInput {
  return {
    incomeKobo: 0,
    rules: [],
    keepMinimumKobo: 0,
    feeFor: noFee,
    debitFeeKobo: 0,
    ...overrides,
  };
}

describe('allocate - worked example 1 (NGN 600,000, no fees)', () => {
  const rules = [
    rule({ id: 'a', kind: 'percent', value: 1000, priority: 1 }),
    rule({ id: 'mother', value: 10_000_000, priority: 2 }),
    rule({ id: 'brother', value: 5_000_000, priority: 3 }),
    rule({ id: 'savings', value: 20_000_000, priority: 4 }),
  ];

  const output = allocate(input({ incomeKobo: 60_000_000, rules }));

  it('funds every rule fully', () => {
    expect(
      output.lines.map((line) => [line.ruleId, line.desiredKobo, line.payoutKobo, line.status]),
    ).toEqual([
      ['a', 6_000_000, 6_000_000, 'full'],
      ['mother', 10_000_000, 10_000_000, 'full'],
      ['brother', 5_000_000, 5_000_000, 'full'],
      ['savings', 20_000_000, 20_000_000, 'full'],
    ]);
  });

  it('debits only the allocated total and leaves the rest', () => {
    expect(output.totalPayoutKobo).toBe(41_000_000);
    expect(output.totalFeesKobo).toBe(0);
    expect(output.totalDebitKobo).toBe(41_000_000);
    expect(output.remainderKobo).toBe(19_000_000);
  });
});

describe('allocate - worked example 2 (NGN 350,000, priority shortfall)', () => {
  const rules = [
    rule({ id: 'mother', value: 10_000_000, priority: 1 }),
    rule({ id: 'brother', value: 5_000_000, priority: 2 }),
    rule({ id: 'a', kind: 'percent', value: 1000, priority: 3 }),
    rule({ id: 'savings', value: 20_000_000, priority: 4 }),
  ];

  const output = allocate(input({ incomeKobo: 35_000_000, rules }));

  it('funds in priority order and reduces the lowest-priority rule', () => {
    expect(output.lines.map((line) => [line.ruleId, line.payoutKobo, line.status])).toEqual([
      ['mother', 10_000_000, 'full'],
      ['brother', 5_000_000, 'full'],
      ['a', 3_500_000, 'full'],
      ['savings', 16_500_000, 'reduced'],
    ]);
  });

  it('debits the whole income when the plan exceeds it', () => {
    expect(output.totalPayoutKobo).toBe(35_000_000);
    expect(output.totalDebitKobo).toBe(35_000_000);
    expect(output.remainderKobo).toBe(0);
  });
});

describe('allocate - edge cases', () => {
  it('returns empty totals when there are no rules', () => {
    const output = allocate(input({ incomeKobo: 12_345 }));
    expect(output.lines).toEqual([]);
    expect(output.totalPayoutKobo).toBe(0);
    expect(output.totalFeesKobo).toBe(0);
    expect(output.totalDebitKobo).toBe(0);
    expect(output.remainderKobo).toBe(12_345);
  });

  it('skips everything but still reports desired amounts when nothing is spendable', () => {
    const rules = [rule({ id: 'r', value: 50_000 })];
    for (const overrides of [
      { incomeKobo: 0 },
      { incomeKobo: 100_000, keepMinimumKobo: 100_000 },
      { incomeKobo: 100_000, keepMinimumKobo: 150_000 },
    ]) {
      const output = allocate(input({ rules, ...overrides }));
      expect(output.lines).toEqual([
        {
          ruleId: 'r',
          destinationId: 'dest-r',
          desiredKobo: 50_000,
          payoutKobo: 0,
          feeKobo: 0,
          status: 'skipped',
        },
      ]);
      expect(output.totalDebitKobo).toBe(0);
      expect(output.remainderKobo).toBe(overrides.incomeKobo);
    }
  });

  it('honours keepMinimumKobo when reducing', () => {
    const output = allocate(
      input({
        incomeKobo: 100_000,
        keepMinimumKobo: 40_000,
        rules: [rule({ id: 'r', value: 70_000 })],
      }),
    );
    expect(output.lines[0]?.payoutKobo).toBe(60_000);
    expect(output.lines[0]?.status).toBe('reduced');
    expect(output.remainderKobo).toBe(40_000);
  });

  it('charges the debit fee only when something is paid out', () => {
    const funded = allocate(
      input({
        incomeKobo: 100_000,
        debitFeeKobo: 5_000,
        rules: [rule({ id: 'r', value: 10_000 })],
      }),
    );
    expect(funded.totalPayoutKobo).toBe(10_000);
    expect(funded.totalDebitKobo).toBe(15_000);
    expect(funded.remainderKobo).toBe(85_000);

    const unfunded = allocate(
      input({
        incomeKobo: 20_000,
        keepMinimumKobo: 15_000,
        debitFeeKobo: 5_000,
        rules: [rule({ id: 'r', value: 10_000 })],
      }),
    );
    expect(unfunded.totalPayoutKobo).toBe(0);
    expect(unfunded.totalDebitKobo).toBe(0);
    expect(unfunded.remainderKobo).toBe(20_000);
  });

  it('enforces the minimum payout amount', () => {
    const exact = allocate(
      input({ incomeKobo: 10_000, rules: [rule({ id: 'r', value: 10_000 })] }),
    );
    expect(exact.lines[0]?.status).toBe('full');

    const belowMinimum = allocate(
      input({ incomeKobo: 100_000, rules: [rule({ id: 'r', value: 9_999 })] }),
    );
    expect(belowMinimum.lines[0]?.status).toBe('skipped');

    const customMinimum = allocate(
      input({ incomeKobo: 100, minPayoutKobo: 100, rules: [rule({ id: 'r', value: 100 })] }),
    );
    expect(customMinimum.lines[0]?.status).toBe('full');
  });

  it('skips a rule with the skip shortfall policy even when it could be reduced', () => {
    const output = allocate(
      input({
        incomeKobo: 50_000,
        rules: [
          rule({ id: 'first', value: 100_000, priority: 1, onShortfall: 'skip' }),
          rule({ id: 'second', value: 10_000, priority: 2 }),
        ],
      }),
    );
    expect(output.lines.map((line) => [line.ruleId, line.payoutKobo, line.status])).toEqual([
      ['first', 0, 'skipped'],
      ['second', 10_000, 'full'],
    ]);
  });

  it('orders by priority, then createdAt, then id', () => {
    const rules = [
      rule({ id: 'b', priority: 1, createdAt: '2026-01-01T00:00:02.000Z', value: 10_000 }),
      rule({ id: 'a', priority: 1, createdAt: '2026-01-01T00:00:01.000Z', value: 10_000 }),
      rule({ id: 'c', priority: 1, createdAt: '2026-01-01T00:00:01.000Z', value: 10_000 }),
      rule({ id: 'z', priority: 2, createdAt: '2026-01-01T00:00:09.000Z', value: 10_000 }),
    ];
    const output = allocate(input({ incomeKobo: 20_000, rules }));
    expect(output.lines.map((line) => line.ruleId)).toEqual(['a', 'c', 'b', 'z']);
    expect(output.lines.map((line) => line.status)).toEqual(['full', 'full', 'skipped', 'skipped']);
  });

  it('only funds fully when the payout fee fits', () => {
    const flatFee = (): number => 500;
    const output = allocate(
      input({
        incomeKobo: 15_000,
        feeFor: flatFee,
        rules: [rule({ id: 'r', value: 20_000 })],
      }),
    );
    expect(output.lines[0]).toMatchObject({ payoutKobo: 14_500, feeKobo: 500, status: 'reduced' });
    expect(output.totalFeesKobo).toBe(500);
    expect(output.totalDebitKobo).toBe(15_000);
  });

  it('reduces to the largest affordable amount with a percentage fee', () => {
    const onePercentFee = (amountKobo: number): number => Math.floor(amountKobo / 100);
    const incomeKobo = 1_000_000;
    const output = allocate(
      input({
        incomeKobo,
        minPayoutKobo: 100,
        feeFor: onePercentFee,
        rules: [rule({ id: 'r', value: 5_000_000 })],
      }),
    );
    const line = output.lines[0]!;
    expect(line.status).toBe('reduced');
    expect(line.payoutKobo + line.feeKobo).toBeLessThanOrEqual(incomeKobo);
    for (let candidate = line.payoutKobo + 1; candidate < 5_000_000; candidate += 1) {
      if (candidate + onePercentFee(candidate) <= incomeKobo) {
        throw new Error(`expected ${line.payoutKobo} to be the largest affordable payout`);
      }
    }
  });

  it('breaks id ties in ascending order', () => {
    const rules = [
      rule({ id: 'b', priority: 1, createdAt: '2026-01-01T00:00:00.000Z' }),
      rule({ id: 'a', priority: 1, createdAt: '2026-01-01T00:00:00.000Z' }),
    ];
    const output = allocate(input({ incomeKobo: 10_000, rules }));
    expect(output.lines.map((line) => line.ruleId)).toEqual(['a', 'b']);
  });

  it('keeps input order for rules that compare equal', () => {
    const base = {
      id: 'same',
      priority: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      value: 10_000,
    } as const;
    const rules = [
      rule({ ...base, destinationId: 'first' }),
      rule({ ...base, destinationId: 'second' }),
    ];
    const output = allocate(input({ incomeKobo: 10_000, rules }));
    expect(output.lines.map((line) => line.destinationId)).toEqual(['first', 'second']);
    expect(output.lines.map((line) => line.status)).toEqual(['full', 'skipped']);
  });

  it('treats a zero-value rule as skipped', () => {
    const output = allocate(
      input({
        incomeKobo: 100_000,
        rules: [rule({ id: 'pct', kind: 'percent', value: 0 }), rule({ id: 'fixed', value: 0 })],
      }),
    );
    expect(output.lines.map((line) => line.status)).toEqual(['skipped', 'skipped']);
  });
});

describe('allocate - input validation', () => {
  const valid = [rule({ id: 'r', value: 10_000 })];

  it.each([
    ['negative income', { incomeKobo: -1 }],
    ['fractional income', { incomeKobo: 1.5 }],
    ['negative keep minimum', { keepMinimumKobo: -1 }],
    ['negative debit fee', { debitFeeKobo: -1 }],
    ['zero minimum payout', { minPayoutKobo: 0 }],
  ])('rejects %s', (_label, overrides) => {
    expect(() => allocate(input({ incomeKobo: 100_000, rules: valid, ...overrides }))).toThrow(
      MoneyError,
    );
  });

  it('rejects invalid priorities and rule values', () => {
    expect(() =>
      allocate(input({ incomeKobo: 100_000, rules: [rule({ id: 'r', priority: 0 })] })),
    ).toThrow(MoneyError);
    expect(() =>
      allocate(input({ incomeKobo: 100_000, rules: [rule({ id: 'r', priority: 1.5 })] })),
    ).toThrow(MoneyError);
    expect(() =>
      allocate(input({ incomeKobo: 100_000, rules: [rule({ id: 'r', value: -1 })] })),
    ).toThrow(MoneyError);
    expect(() =>
      allocate(
        input({ incomeKobo: 100_000, rules: [rule({ id: 'r', kind: 'percent', value: 10_001 })] }),
      ),
    ).toThrow(MoneyError);
  });

  it('rejects fee functions returning invalid amounts', () => {
    expect(() => allocate(input({ incomeKobo: 100_000, rules: valid, feeFor: () => -1 }))).toThrow(
      MoneyError,
    );
    expect(() => allocate(input({ incomeKobo: 100_000, rules: valid, feeFor: () => 1.5 }))).toThrow(
      MoneyError,
    );
  });
});
