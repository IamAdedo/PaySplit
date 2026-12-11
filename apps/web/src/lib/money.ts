/**
 * The API stores every amount in kobo (₦1 = 100 kobo). Forms work in naira;
 * convert only at the API boundary with these helpers.
 */
const KOBO_PER_NAIRA = 100;

export const nairaToKobo = (naira: number): number => Math.round(naira * KOBO_PER_NAIRA);
export const koboToNaira = (kobo: number): number => kobo / KOBO_PER_NAIRA;

const nairaFormatter = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  currencyDisplay: 'narrowSymbol',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 85000000 → "₦850,000.00" */
export const formatKobo = (kobo: number): string => nairaFormatter.format(koboToNaira(kobo));

const wholeNairaFormatter = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  currencyDisplay: 'narrowSymbol',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** For balances and cards: 85000000 → "₦850,000", 85000050 → "₦850,000.5". */
export const formatKoboShort = (kobo: number): string =>
  wholeNairaFormatter.format(koboToNaira(kobo));

/** Parses user input such as "₦850,000.50" into naira; null when empty or invalid. */
export function parseNaira(input: string): number | null {
  const cleaned = input.replace(/[^\d.]/g, '');
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/** Live-formats what the user types: "850000.5" → "₦850,000.5" (keeps a trailing "." while typing). */
export function formatNairaInput(input: string): string {
  const cleaned = input.replace(/[^\d.]/g, '');
  if (!cleaned) return '';
  const [whole = '', ...rest] = cleaned.split('.');
  const decimals = rest.join('').slice(0, 2);
  const grouped = (whole.replace(/^0+(?=\d)/, '') || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `₦${grouped}${cleaned.includes('.') ? `.${decimals}` : ''}`;
}
