import type { SplitRuleSummary } from '@/lib/api';
import { formatKoboShort } from '@/lib/money';

/** A split rule as embedded in wallet / beneficiary details ("Linked Rule"). */
export interface LinkedRule {
  id: string;
  name: string;
  priority?: number;
  method: 'fixed' | 'percentage';
  /** fixed: kobo. percentage: percent. */
  value: number;
  status: 'active' | 'paused' | string;
  updatedAt?: string;
}

/**
 * Our API's SplitRuleSummary → the reference's LinkedRule. Percentage rules are
 * stored in basis points (2000 = 20%), fixed rules in kobo.
 * Returns null when there is no rule (or no usable id).
 */
export function toLinkedRule(value: unknown): LinkedRule | null {
  if (!value || typeof value !== 'object') return null;
  const rule = value as Partial<SplitRuleSummary>;
  if (typeof rule.id !== 'string' || rule.id === '') return null;
  const method = rule.kind === 'percent' ? 'percentage' : 'fixed';
  const rawValue = typeof rule.value === 'number' ? rule.value : 0;
  return {
    id: rule.id,
    name: rule.name ?? 'Split rule',
    priority: rule.priority,
    method,
    value: method === 'percentage' ? rawValue / 100 : rawValue,
    status: rule.status ?? 'active',
    updatedAt: rule.createdAt,
  };
}

/** "20%" or "₦30,000" */
export const formatRuleValue = (rule: Pick<LinkedRule, 'method' | 'value'>): string =>
  rule.method === 'percentage' ? `${rule.value}%` : formatKoboShort(rule.value);
