import { describe, expect, it } from 'vitest';

import { allocateSplit, MoneyError } from './index';
import type { SplitRule } from './index';

let sequence = 0;

function rule(overrides: Partial<SplitRule> & Pick<SplitRule, 'id'>): SplitRule {
  sequence += 1;
  return {
    destinationId: `dest-${overrides.id}`,
    destinationType: 'wallet',
    kind: 'fixed',
    value: 10_000,
    priority: 1,
    createdAt: `2026-01-01T00:00:${String(sequence).padStart(2, '0')}.000Z`,
    ...overrides,
  };
}

describe('allocateSplit - ordering and priority', () => {
  it('executes rules by priority, then creation time, then id', () => {
    const rules = [
      rule({ id: 'c', priority: 2, value: 10_000 }),
      rule({ id: 'b', priority: 1, createdAt: '2026-01-01T00:00:02.000Z', value: 10_000 }),
      rule({ id: 'a', priority: 1, createdAt: '2026-01-01T00:00:01.000Z', value: 10_000 }),
    ];
    const output = allocateSplit({ salaryKobo: 25_000, rules });
    expect(output.lines.map((line) => line.ruleId)).toEqual(['a', 'b', 'c']);
  });

  it('orders equal priorities by creation time regardless of input order', () => {
    const older = rule({ id: 'older', priority: 1, createdAt: '2026-01-01T00:00:01.000Z' });
    const newer = rule({ id: 'newer', priority: 1, createdAt: '2026-01-01T00:00:02.000Z' });
    const output = allocateSplit({ salaryKobo: 20_000, rules: [newer, older] });
    expect(output.lines.map((line) => line.ruleId)).toEqual(['older', 'newer']);
  });

  it('keeps rules that compare equal in input order', () => {
    const base = {
      id: 'same',
      priority: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      value: 10_000,
    };
    const output = allocateSplit({
      salaryKobo: 10_000,
      rules: [
        rule({ ...base, destinationId: 'first' }),
        rule({ ...base, destinationId: 'second' }),
      ],
    });
    expect(output.lines.map((line) => line.destinationId)).toEqual(['first', 'second']);
    expect(output.lines.map((line) => line.status)).toEqual([
      'success',
      'skipped_insufficient_funds',
    ]);
  });

  it('skips a rule that cannot be fully funded and keeps evaluating later rules', () => {
    const output = allocateSplit({
      salaryKobo: 35_000_000,
      rules: [
        rule({ id: 'mother', priority: 1, value: 10_000_000 }),
        rule({ id: 'brother', priority: 2, value: 5_000_000 }),
        rule({ id: 'a', priority: 3, kind: 'percent', value: 1000 }),
        rule({ id: 'savings', priority: 4, value: 20_000_000 }),
      ],
    });

    expect(
      output.lines.map((line) => [
        line.ruleId,
        line.requestedKobo,
        line.allocatedKobo,
        line.status,
      ]),
    ).toEqual([
      ['mother', 10_000_000, 10_000_000, 'success'],
      ['brother', 5_000_000, 5_000_000, 'success'],
      ['a', 3_500_000, 3_500_000, 'success'],
      ['savings', 20_000_000, 0, 'skipped_insufficient_funds'],
    ]);
    expect(output.lines[3]?.availableKobo).toBe(16_500_000);
    expect(output.totalAllocatedKobo).toBe(18_500_000);
    expect(output.remainderKobo).toBe(16_500_000);
    expect(output.status).toBe('partially_completed');
  });
});

describe('allocateSplit - percentage base', () => {
  it('computes percentages from the original salary, not the shrinking remainder', () => {
    const output = allocateSplit({
      salaryKobo: 60_000_000,
      rules: [
        rule({ id: 'rent', priority: 1, value: 50_000_000 }),
        rule({ id: 'savings', priority: 2, kind: 'percent', value: 1000 }),
      ],
    });
    expect(output.lines[1]?.requestedKobo).toBe(6_000_000);
    expect(output.lines[1]?.status).toBe('success');
  });

  it('floors fractional kobo for percentage rules', () => {
    const output = allocateSplit({
      salaryKobo: 99,
      rules: [rule({ id: 'pct', kind: 'percent', value: 1050 })],
    });
    expect(output.lines[0]?.requestedKobo).toBe(10);
  });
});

describe('allocateSplit - available funds', () => {
  it('evaluates against available funds when they are below the salary', () => {
    const output = allocateSplit({
      salaryKobo: 60_000_000,
      availableKobo: 12_000_000,
      rules: [
        rule({ id: 'pct', priority: 1, kind: 'percent', value: 1000 }),
        rule({ id: 'fixed', priority: 2, value: 5_000_000 }),
        rule({ id: 'last', priority: 3, value: 3_000_000 }),
      ],
    });
    expect(output.lines.map((line) => line.status)).toEqual([
      'success',
      'success',
      'skipped_insufficient_funds',
    ]);
    expect(output.totalAllocatedKobo).toBe(11_000_000);
    expect(output.remainderKobo).toBe(49_000_000);
  });

  it('reports failed when no rule can be funded', () => {
    const output = allocateSplit({
      salaryKobo: 1_000,
      rules: [rule({ id: 'big', value: 10_000 })],
    });
    expect(output.lines[0]?.status).toBe('skipped_insufficient_funds');
    expect(output.status).toBe('failed');
  });

  it('reports successful for an empty rule set', () => {
    const output = allocateSplit({ salaryKobo: 12_345, rules: [] });
    expect(output.lines).toEqual([]);
    expect(output.totalAllocatedKobo).toBe(0);
    expect(output.remainderKobo).toBe(12_345);
    expect(output.status).toBe('successful');
  });
});

describe('allocateSplit - validation', () => {
  it('rejects invalid money and rule values', () => {
    const valid = [rule({ id: 'r', value: 1_000 })];
    expect(() => allocateSplit({ salaryKobo: -1, rules: valid })).toThrow(MoneyError);
    expect(() => allocateSplit({ salaryKobo: 1.5, rules: valid })).toThrow(MoneyError);
    expect(() => allocateSplit({ salaryKobo: 1_000, availableKobo: -1, rules: valid })).toThrow(
      MoneyError,
    );
    expect(() => allocateSplit({ salaryKobo: 1_000, availableKobo: 2_000, rules: valid })).toThrow(
      MoneyError,
    );
    expect(() =>
      allocateSplit({ salaryKobo: 1_000, rules: [rule({ id: 'r', priority: 0 })] }),
    ).toThrow(MoneyError);
    expect(() =>
      allocateSplit({ salaryKobo: 1_000, rules: [rule({ id: 'r', value: -1 })] }),
    ).toThrow(MoneyError);
    expect(() =>
      allocateSplit({
        salaryKobo: 1_000,
        rules: [rule({ id: 'r', kind: 'percent', value: 10_001 })],
      }),
    ).toThrow(MoneyError);
  });
});
