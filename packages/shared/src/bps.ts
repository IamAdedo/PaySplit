import { MoneyError } from './errors';
import { assertKobo } from './money';

/** Basis-point denominator: 10,000 bps = 100%. */
export const BPS_DENOMINATOR = 10_000;

/** True when `value` is an integer number of basis points in `[0, 10000]`. */
export function isBps(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= BPS_DENOMINATOR
  );
}

/** Asserts that `value` is a valid basis-point value. */
export function assertBps(value: number, label = 'bps'): void {
  if (!isBps(value)) {
    throw new MoneyError(
      `${label} must be an integer between 0 and ${BPS_DENOMINATOR}, received ${String(value)}`,
    );
  }
}

/**
 * Applies basis points to a non-negative kobo amount:
 * `floor(amountKobo * bps / 10000)`, computed exactly with BigInt.
 */
export function applyBps(amountKobo: number, bps: number): number {
  assertKobo(amountKobo, 'amountKobo');
  if (amountKobo < 0) {
    throw new MoneyError(`amountKobo must be non-negative, received ${amountKobo}`);
  }
  assertBps(bps);
  const result = (BigInt(amountKobo) * BigInt(bps)) / BigInt(BPS_DENOMINATOR);
  return Number(result);
}

/**
 * Converts a percentage (`10.25` = 10.25%) to basis points. The percentage may
 * have at most two decimal places and must be within `[0, 100]`.
 */
export function percentToBps(percent: number): number {
  if (typeof percent !== 'number' || !Number.isFinite(percent)) {
    throw new MoneyError(`percent must be a finite number, received ${String(percent)}`);
  }
  const exact = percent * 100;
  const rounded = Math.round(exact);
  if (Math.abs(exact - rounded) > 1e-6) {
    throw new MoneyError(`percent has more than 2 decimal places: ${percent}`);
  }
  if (rounded < 0 || rounded > BPS_DENOMINATOR) {
    throw new MoneyError(`percent must be between 0 and 100, received ${percent}`);
  }
  return rounded;
}

/** Converts basis points to a percentage for display only. */
export function bpsToPercent(bps: number): number {
  assertBps(bps);
  return bps / 100;
}

/** Formats basis points as a fixed two-decimal percentage, e.g. `10.50%`. */
export function formatBps(bps: number): string {
  assertBps(bps);
  const whole = Math.trunc(bps / 100);
  const fraction = String(bps % 100).padStart(2, '0');
  return `${whole}.${fraction}%`;
}
