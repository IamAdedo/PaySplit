import { MoneyError } from './errors';

/** Number of kobo in one naira (NGN 1 = 100 kobo). */
export const KOBO_PER_NAIRA = 100;

/**
 * True when `value` is a safe integer number of kobo.
 * Signed amounts are allowed (ledger entries carry a sign).
 */
export function isKobo(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

/** Asserts that `value` is a safe integer number of kobo. */
export function assertKobo(value: number, label = 'amount'): void {
  if (!isKobo(value)) {
    throw new MoneyError(
      `${label} must be a safe integer number of kobo, received ${String(value)}`,
    );
  }
}

/**
 * Converts naira to kobo. The naira amount may have at most two decimal places;
 * anything more is rejected instead of silently rounded.
 */
export function nairaToKobo(naira: number): number {
  if (typeof naira !== 'number' || !Number.isFinite(naira)) {
    throw new MoneyError(`naira amount must be a finite number, received ${String(naira)}`);
  }
  const exact = naira * KOBO_PER_NAIRA;
  const rounded = Math.round(exact);
  if (Math.abs(exact - rounded) > 1e-6) {
    throw new MoneyError(`naira amount has more than 2 decimal places: ${naira}`);
  }
  assertKobo(rounded, 'kobo');
  return rounded;
}

/**
 * Converts kobo to naira for display only (the result may be a fractional
 * number). Use {@link formatKobo} for canonical output.
 */
export function koboToNaira(kobo: number): number {
  assertKobo(kobo, 'kobo');
  return kobo / KOBO_PER_NAIRA;
}

/** Formats a kobo amount as `₦1,234.56` (or `-₦1,234.56` when negative). */
export function formatKobo(kobo: number): string {
  assertKobo(kobo, 'kobo');
  const value = BigInt(kobo);
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  const naira = (abs / BigInt(KOBO_PER_NAIRA)).toString();
  const koboPart = (abs % BigInt(KOBO_PER_NAIRA)).toString().padStart(2, '0');
  const grouped = naira.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}₦${grouped}.${koboPart}`;
}

/** Adds two kobo amounts, throwing on invalid input or unsafe overflow. */
export function addKobo(a: number, b: number): number {
  assertKobo(a, 'a');
  assertKobo(b, 'b');
  const result = a + b;
  if (!Number.isSafeInteger(result)) {
    throw new MoneyError(`kobo addition overflow: ${a} + ${b}`);
  }
  return result;
}

/** Subtracts two kobo amounts, throwing on invalid input or unsafe overflow. */
export function subKobo(a: number, b: number): number {
  assertKobo(a, 'a');
  assertKobo(b, 'b');
  const result = a - b;
  if (!Number.isSafeInteger(result)) {
    throw new MoneyError(`kobo subtraction overflow: ${a} - ${b}`);
  }
  return result;
}

/** Sums kobo amounts with overflow checks; an empty list sums to zero. */
export function sumKobo(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => addKobo(total, amount), 0);
}
