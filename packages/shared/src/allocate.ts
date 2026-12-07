import { applyBps } from './bps';
import { MoneyError } from './errors';
import { addKobo, assertKobo, subKobo } from './money';

export type RuleKind = 'percent' | 'fixed';
export type ShortfallPolicy = 'reduce' | 'skip';
export type AllocationLineStatus = 'full' | 'reduced' | 'skipped';

export type Rule = {
  id: string;
  kind: RuleKind;
  /** Basis points for `percent` rules, kobo for `fixed` rules. */
  value: number;
  /** 1 = highest priority, funded first. */
  priority: number;
  destinationId: string;
  onShortfall: ShortfallPolicy;
  createdAt: string;
};

export type AllocationInput = {
  incomeKobo: number;
  rules: Rule[];
  /** Minimum part of the income to leave untouched. */
  keepMinimumKobo: number;
  feeFor: (amountKobo: number) => number;
  debitFeeKobo: number;
  /** Provider minimum transfer; defaults to {@link DEFAULT_MIN_PAYOUT_KOBO}. */
  minPayoutKobo?: number;
};

export type AllocationLine = {
  ruleId: string;
  destinationId: string;
  desiredKobo: number;
  payoutKobo: number;
  feeKobo: number;
  status: AllocationLineStatus;
};

export type AllocationOutput = {
  lines: AllocationLine[];
  totalPayoutKobo: number;
  totalFeesKobo: number;
  totalDebitKobo: number;
  remainderKobo: number;
};

/** Provider minimum transfer: NGN 100 in kobo. */
export const DEFAULT_MIN_PAYOUT_KOBO = 10_000;

type FeeFn = (amountKobo: number) => number;

function assertNonNegative(value: number, label: string): void {
  assertKobo(value, label);
  if (value < 0) {
    throw new MoneyError(`${label} must be non-negative, received ${value}`);
  }
}

/** Calls `feeFor` and validates the returned amount as non-negative kobo. */
function checkedFee(feeFor: FeeFn, amountKobo: number): number {
  const fee = feeFor(amountKobo);
  assertKobo(fee, 'fee');
  if (fee < 0) {
    throw new MoneyError(`fee must be non-negative, received ${fee}`);
  }
  return fee;
}

function compareRules(a: Rule, b: Rule): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

function desiredKoboFor(rule: Rule, incomeKobo: number): number {
  if (rule.kind === 'percent') {
    return applyBps(incomeKobo, rule.value);
  }
  assertNonNegative(rule.value, `rule ${rule.id} value`);
  return rule.value;
}

/**
 * Largest amount `a` with `minPayout <= a < desired` and
 * `a + feeFor(a) <= remaining`, or `null` when none fits.
 * Assumes `feeFor` is non-decreasing so binary search is valid.
 */
function largestAffordable(
  remainingKobo: number,
  minPayoutKobo: number,
  desiredKobo: number,
  feeFor: FeeFn,
): number | null {
  let low = minPayoutKobo;
  let high = desiredKobo - 1;
  let best: number | null = null;

  while (low <= high) {
    const mid = low + Math.floor((high - low) / 2);
    if (checkedFee(feeFor, mid) <= remainingKobo - mid) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return best;
}

/**
 * Pure allocation engine (PRD §6.2): splits `incomeKobo` across rules in
 * priority order, funding each rule fully when possible and otherwise
 * reducing or skipping it per its shortfall policy. No I/O.
 *
 * Lines are returned in funding order (priority, then createdAt, then id).
 */
export function allocate(input: AllocationInput): AllocationOutput {
  const {
    incomeKobo,
    rules,
    keepMinimumKobo,
    feeFor,
    debitFeeKobo,
    minPayoutKobo = DEFAULT_MIN_PAYOUT_KOBO,
  } = input;

  assertNonNegative(incomeKobo, 'incomeKobo');
  assertNonNegative(keepMinimumKobo, 'keepMinimumKobo');
  assertNonNegative(debitFeeKobo, 'debitFeeKobo');
  assertKobo(minPayoutKobo, 'minPayoutKobo');
  if (minPayoutKobo <= 0) {
    throw new MoneyError(`minPayoutKobo must be positive, received ${minPayoutKobo}`);
  }
  for (const rule of rules) {
    if (!Number.isSafeInteger(rule.priority) || rule.priority < 1) {
      throw new MoneyError(
        `rule ${rule.id} priority must be a positive integer, received ${String(rule.priority)}`,
      );
    }
  }

  const afterKeepKobo = subKobo(incomeKobo, keepMinimumKobo);
  const spendableKobo = afterKeepKobo > debitFeeKobo ? afterKeepKobo - debitFeeKobo : 0;

  const ordered = [...rules].sort(compareRules);
  const lines: AllocationLine[] = [];
  let spentKobo = 0;

  for (const rule of ordered) {
    const desired = desiredKoboFor(rule, incomeKobo);
    const remainingKobo = spendableKobo - spentKobo;
    const fullFee = checkedFee(feeFor, desired);

    let payoutKobo = 0;
    let feeKobo = 0;
    let status: AllocationLineStatus = 'skipped';

    if (desired >= minPayoutKobo && fullFee <= remainingKobo - desired) {
      payoutKobo = desired;
      feeKobo = fullFee;
      status = 'full';
    } else if (rule.onShortfall === 'reduce') {
      const affordable = largestAffordable(remainingKobo, minPayoutKobo, desired, feeFor);
      if (affordable !== null) {
        payoutKobo = affordable;
        feeKobo = checkedFee(feeFor, affordable);
        status = 'reduced';
      }
    }

    spentKobo += payoutKobo + feeKobo;
    lines.push({
      ruleId: rule.id,
      destinationId: rule.destinationId,
      desiredKobo: desired,
      payoutKobo,
      feeKobo,
      status,
    });
  }

  const totalPayoutKobo = lines.reduce((total, line) => addKobo(total, line.payoutKobo), 0);
  const totalFeesKobo = lines.reduce((total, line) => addKobo(total, line.feeKobo), 0);
  const totalDebitKobo =
    totalPayoutKobo > 0 ? addKobo(addKobo(totalPayoutKobo, totalFeesKobo), debitFeeKobo) : 0;
  const remainderKobo = subKobo(incomeKobo, totalDebitKobo);

  return { lines, totalPayoutKobo, totalFeesKobo, totalDebitKobo, remainderKobo };
}
