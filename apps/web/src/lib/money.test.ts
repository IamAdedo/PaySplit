import { describe, expect, it } from 'vitest';
import {
  formatKobo,
  formatKoboShort,
  formatNairaInput,
  koboToNaira,
  nairaToKobo,
  parseNaira,
} from './money';

describe('naira ↔ kobo', () => {
  it('converts naira to whole kobo, rounding float error away', () => {
    expect(nairaToKobo(850000)).toBe(85_000_000);
    expect(nairaToKobo(0.1 + 0.2)).toBe(30); // 0.30000000000000004
    expect(nairaToKobo(19.99)).toBe(1999);
  });

  it('converts kobo back to naira', () => {
    expect(koboToNaira(85_000_050)).toBe(850000.5);
  });
});

describe('formatting', () => {
  it('formats kobo with two decimals', () => {
    expect(formatKobo(85_000_000)).toBe('₦850,000.00');
  });

  it('drops trailing zero decimals in the short format', () => {
    expect(formatKoboShort(85_000_000)).toBe('₦850,000');
    expect(formatKoboShort(85_000_050)).toBe('₦850,000.5');
  });
});

describe('parseNaira', () => {
  it('parses formatted input', () => {
    expect(parseNaira('₦850,000.50')).toBe(850000.5);
  });

  it('returns null for empty or invalid input', () => {
    expect(parseNaira('')).toBeNull();
    expect(parseNaira('abc')).toBeNull();
    expect(parseNaira('1.2.3')).toBeNull();
  });
});

describe('formatNairaInput', () => {
  it('groups thousands and keeps a trailing dot while typing', () => {
    expect(formatNairaInput('850000')).toBe('₦850,000');
    expect(formatNairaInput('850000.')).toBe('₦850,000.');
  });

  it('caps decimals at two and strips leading zeros', () => {
    expect(formatNairaInput('12.3456')).toBe('₦12.34');
    expect(formatNairaInput('000123')).toBe('₦123');
  });

  it('returns empty for no digits', () => {
    expect(formatNairaInput('₦')).toBe('');
  });
});
