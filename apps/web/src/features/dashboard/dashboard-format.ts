/** "Good Afternoon" by the viewer's local time. */
export function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

const ordinal = (n: number) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
};

/** ["Saturday", "December 25th, 2025"] */
export function heroDate(now = new Date()): [string, string] {
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' });
  const month = now.toLocaleDateString('en-US', { month: 'long' });
  return [weekday, `${month} ${ordinal(now.getDate())}, ${now.getFullYear()}`];
}

/** Parses "YYYY-MM-DD" or "YYYY-MM" as a local date (no UTC shift). */
export function parseDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m) return null;
  return new Date(y, m - 1, d || 1);
}

/** "2026-12-29" → "Dec 29, 2026" */
export function formatDay(value: string | null | undefined): string | null {
  const date = parseDay(value);
  return date
    ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null;
}

/** Local YYYY-MM-DD for API date params. */
export function toIsoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Next occurrence of the configured salary day, as YYYY-MM-DD. Day 31 falls on
 * the last day of short months, matching how the API clamps paydays.
 */
export function nextPayday(day: number | null | undefined, now = new Date()): string | null {
  if (day == null || day < 1) return null;
  const year = now.getFullYear();
  const month = now.getMonth();
  const thisMonth = new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate()));
  if (thisMonth.getTime() > now.getTime()) return toIsoDay(thisMonth);
  const nextMonth = new Date(
    year,
    month + 1,
    Math.min(day, new Date(year, month + 2, 0).getDate()),
  );
  return toIsoDay(nextMonth);
}
