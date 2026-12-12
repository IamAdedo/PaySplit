import type { SplitRuleSummary } from '@/lib/api';
import { formatKoboShort } from '@/lib/money';

export type SplitDestinationType = 'wallet' | 'beneficiary';
export type SplitMethod = 'fixed' | 'percentage';
export type SplitRuleStatusFilter = 'all' | 'active' | 'paused';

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

/** One row of GET /split-rules, normalised for the rules table. */
export interface SplitRuleView {
  id: string;
  name: string;
  priority: number;
  status: 'active' | 'paused' | string;
  method: SplitMethod;
  /** fixed: kobo. percentage: percent. */
  value: number;
  destinationType: SplitDestinationType;
  destinationId: string;
  destinationName: string;
  /** "Mrs. Funke Adebayo (GTBank)" */
  destinationLabel: string;
  /** Our API doesn't expose whether the beneficiary itself is paused. */
  destinationPaused: boolean;
  /** Our API doesn't report how much ran this month; the table shows "—". */
  allocatedThisMonth?: number;
  createdAt?: string;
  /** For SplitRuleFormModal's "Reconfigure" path. */
  linkedRule: LinkedRule;
}

/** Our API's SplitRuleSummary → the reference's SplitRuleView. */
export function toSplitRuleView(rule: SplitRuleSummary): SplitRuleView {
  const method: SplitMethod = rule.kind === 'percent' ? 'percentage' : 'fixed';
  const linkedRule = toLinkedRule(rule) ?? {
    id: rule.id,
    name: rule.name,
    method,
    // Our API stores percent rules in basis points (2000 = 20%).
    value: method === 'percentage' ? rule.value / 100 : rule.value,
    status: rule.status,
  };
  return {
    id: rule.id,
    name: rule.name,
    priority: rule.priority,
    status: rule.status,
    method,
    value: linkedRule.value,
    destinationType: rule.destinationType,
    destinationId: rule.destinationId,
    destinationName: rule.destinationName,
    destinationLabel:
      rule.destinationType === 'wallet' ? `${rule.destinationName} (wallet)` : rule.destinationName,
    destinationPaused: false,
    createdAt: rule.createdAt,
    linkedRule,
  };
}

export interface SplitRuleSummarySegment {
  ruleId: string;
  name: string;
  destinationName: string;
  destinationType: SplitDestinationType;
  /** The API has no wallet accents here; the bar falls back to the design palette. */
  color: string | null;
  amount: number;
  percent: number;
}

/** The reference's GET /split-rules/summary; our API has no such endpoint. */
export interface SplitRulesSummary {
  baselineSalary: number;
  totalAllocated: number;
  allocatedPercent: number | null;
  remainder: number;
  remainderPercent: number | null;
  overAllocated: boolean;
  activeRules: number;
  toWallets: number;
  toBeneficiaries: number;
  segments: SplitRuleSummarySegment[];
}

/**
 * Our API has no /split-rules/summary endpoint: derive it from the rules and the
 * salary baseline saved on the plan (GET /plan `expectedKobo`). Fixed rule values are
 * kobo; percent rule values are percent of salary.
 */
export function toSplitRulesSummary(
  rules: SplitRuleView[],
  baselineSalary: number,
): SplitRulesSummary {
  const running = rules.filter((rule) => rule.status !== 'paused');
  const segments = running.map((rule) => {
    const amount =
      rule.method === 'percentage' ? Math.round((baselineSalary * rule.value) / 100) : rule.value;
    return {
      ruleId: rule.id,
      name: rule.name,
      destinationName: rule.destinationName,
      destinationType: rule.destinationType,
      color: null,
      amount,
      percent: baselineSalary > 0 ? Math.round((amount / baselineSalary) * 100) : 0,
    };
  });
  const totalAllocated = segments.reduce((total, segment) => total + segment.amount, 0);
  const remainder = Math.max(0, baselineSalary - totalAllocated);
  return {
    baselineSalary,
    totalAllocated,
    allocatedPercent:
      baselineSalary > 0 ? Math.round((totalAllocated / baselineSalary) * 100) : null,
    remainder,
    remainderPercent: baselineSalary > 0 ? Math.round((remainder / baselineSalary) * 100) : null,
    overAllocated: baselineSalary > 0 && totalAllocated > baselineSalary,
    activeRules: rules.filter((rule) => rule.status === 'active').length,
    toWallets: running.filter((rule) => rule.destinationType === 'wallet').length,
    toBeneficiaries: running.filter((rule) => rule.destinationType === 'beneficiary').length,
    segments,
  };
}
