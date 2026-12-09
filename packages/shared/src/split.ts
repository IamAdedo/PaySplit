import { applyBps } from './bps';
import { MoneyError } from './errors';
import { assertKobo } from './money';

export type SplitRuleKind = 'fixed' | 'percent';
export type SplitDestinationType = 'wallet' | 'beneficiary';

export type SplitRule = {
  id: string;
  destinationId: string;
  destinationType: SplitDestinationType;
  kind: SplitRuleKind;
  /** Kobo for fixed rules, basis points for percentage rules. */
  value: number;
  /** 1 = highest priority. */
  priority: number;
  createdAt: string;
};

export type SplitInput = {
  /** The original confirmed salary payment, in kobo. */
  salaryKobo: number;
  /** Funds currently available for allocation; defaults to the salary. */
  availableKobo?: number;
  rules: SplitRule[];
};

export type SplitLineStatus = 'success' | 'skipped_insufficient_funds';

export type SplitLine = {
  ruleId: string;
  destinationId: string;
  destinationType: SplitDestinationType;
  requestedKobo: number;
  allocatedKobo: number;
  /** Funds available when this rule was evaluated. */
  availableKobo: number;
  status: SplitLineStatus;
};

export type SplitStatus = 'successful' | 'partially_completed' | 'failed';

export type SplitOutput = {
  lines: SplitLine[];
  totalAllocatedKobo: number;
  remainderKobo: number;
  status: SplitStatus;
};

function assertNonNegativeKobo(value: number, label: string): void {
  assertKobo(value, label);
  if (value < 0) {
    throw new MoneyError(`${label} must be non-negative, received ${value}`);
  }
}

function requestedKoboFor(rule: SplitRule, salaryKobo: number): number {
  if (rule.kind === 'percent') {
    return applyBps(salaryKobo, rule.value);
  }
  assertNonNegativeKobo(rule.value, `rule ${rule.id} value`);
  return rule.value;
}

function compareRules(a: SplitRule, b: SplitRule): number {
  const keyA = `${String(a.priority).padStart(10, '0')}|${a.createdAt}|${a.id}`;
  const keyB = `${String(b.priority).padStart(10, '0')}|${b.createdAt}|${b.id}`;
  return keyA < keyB ? -1 : Number(keyA > keyB);
}

/**
 * Allocates one confirmed salary payment across the user's split rules
 * (PRD v2 §6.5–6.6): priority order, percentage of the *original* salary, and
 * skip (never partial) when the full requested amount is unavailable.
 *
 * `remainderKobo` is the part of the salary that stays in the salary account,
 * including funds that were not yet available.
 */
export function allocateSplit(input: SplitInput): SplitOutput {
  assertNonNegativeKobo(input.salaryKobo, 'salaryKobo');
  const availableKobo = input.availableKobo ?? input.salaryKobo;
  assertNonNegativeKobo(availableKobo, 'availableKobo');
  if (availableKobo > input.salaryKobo) {
    throw new MoneyError('availableKobo cannot exceed salaryKobo');
  }

  const ordered = [...input.rules].sort(compareRules);
  let remainingKobo = availableKobo;
  let succeeded = 0;
  let skipped = 0;

  const lines: SplitLine[] = ordered.map((rule) => {
    if (!Number.isSafeInteger(rule.priority) || rule.priority < 1) {
      throw new MoneyError(
        `rule ${rule.id} priority must be a positive integer, received ${String(rule.priority)}`,
      );
    }
    const requestedKobo = requestedKoboFor(rule, input.salaryKobo);
    const availableAtEvaluation = remainingKobo;

    if (requestedKobo <= remainingKobo) {
      remainingKobo -= requestedKobo;
      succeeded += 1;
      return {
        ruleId: rule.id,
        destinationId: rule.destinationId,
        destinationType: rule.destinationType,
        requestedKobo,
        allocatedKobo: requestedKobo,
        availableKobo: availableAtEvaluation,
        status: 'success',
      };
    }

    skipped += 1;
    return {
      ruleId: rule.id,
      destinationId: rule.destinationId,
      destinationType: rule.destinationType,
      requestedKobo,
      allocatedKobo: 0,
      availableKobo: availableAtEvaluation,
      status: 'skipped_insufficient_funds',
    };
  });

  const totalAllocatedKobo = availableKobo - remainingKobo;
  const status: SplitStatus =
    succeeded === 0 && skipped > 0 ? 'failed' : skipped > 0 ? 'partially_completed' : 'successful';

  return {
    lines,
    totalAllocatedKobo,
    remainderKobo: input.salaryKobo - totalAllocatedKobo,
    status,
  };
}
