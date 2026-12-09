const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const INTERNATIONAL_PHONE = /\+234\d{10}/g;
const LOCAL_PHONE = /\b0\d{10}\b/g;
const ELEVEN_DIGITS = /\b\d{11}\b/g;
const TEN_DIGITS = /\b\d{10}\b/g;
const LONG_DIGITS = /\b\d{6,}\b/g;

/**
 * Masks personal identifiers before a narration leaves our boundary (for an
 * LLM call or a log). Emails, Nigerian phone numbers, identity numbers
 * (BVN/NIN, 11 digits), account numbers (10 digits) and any other long digit
 * run are masked. Names are not reliably detectable from text alone, so
 * callers pass already-normalized payer fingerprints instead.
 */
export function redactPII(text: string): string {
  return text
    .replace(EMAIL, '[EMAIL]')
    .replace(INTERNATIONAL_PHONE, '[PHONE]')
    .replace(LOCAL_PHONE, '[PHONE]')
    .replace(ELEVEN_DIGITS, '[ID]')
    .replace(TEN_DIGITS, '[ACCOUNT]')
    .replace(LONG_DIGITS, '[NUMBER]');
}
