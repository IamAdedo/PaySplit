import { describe, expect, it } from 'vitest';

import type { SplitRuleSummary } from '@/lib/api';

import { formatRuleValue, toLinkedRule } from './split-rule.types';

const SUMMARY: SplitRuleSummary = {
  id: 'rule-1',
  name: 'Rent',
  destinationType: 'wallet',
  destinationId: 'wallet-1',
  destinationName: 'Rent Wallet',
  kind: 'percent',
  value: 2000,
  priority: 1,
  status: 'active',
  createdAt: '2026-01-10T09:00:00.000Z',
};

describe('split rule view helpers', () => {
  it('normalises a rule summary, converting basis points to percent', () => {
    expect(toLinkedRule(SUMMARY)).toEqual({
      id: 'rule-1',
      name: 'Rent',
      priority: 1,
      method: 'percentage',
      value: 20,
      status: 'active',
      updatedAt: '2026-01-10T09:00:00.000Z',
    });
  });

  it('keeps fixed amounts in kobo', () => {
    expect(toLinkedRule({ ...SUMMARY, kind: 'fixed', value: 3_000_000 })).toMatchObject({
      method: 'fixed',
      value: 3_000_000,
    });
  });

  it('returns null without an id', () => {
    expect(toLinkedRule(undefined)).toBeNull();
    expect(toLinkedRule({ name: 'Orphan' })).toBeNull();
  });

  it('formats percentage and fixed values', () => {
    expect(formatRuleValue({ method: 'percentage', value: 20 })).toBe('20%');
    expect(formatRuleValue({ method: 'fixed', value: 3_000_000 })).toBe('₦30,000');
  });
});
