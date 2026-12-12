import { describe, expect, it } from 'vitest';

import { ordinal, PAYDAY_OPTIONS } from './payday';

describe('payday helpers', () => {
  it('formats ordinals with the English suffix rules', () => {
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(2)).toBe('2nd');
    expect(ordinal(3)).toBe('3rd');
    expect(ordinal(4)).toBe('4th');
    expect(ordinal(11)).toBe('11th');
    expect(ordinal(12)).toBe('12th');
    expect(ordinal(13)).toBe('13th');
    expect(ordinal(21)).toBe('21st');
    expect(ordinal(22)).toBe('22nd');
    expect(ordinal(31)).toBe('31st');
  });

  it('offers every day of the month', () => {
    expect(PAYDAY_OPTIONS).toHaveLength(31);
    expect(PAYDAY_OPTIONS[0]).toEqual({ value: '1', label: '1st' });
    expect(PAYDAY_OPTIONS[30]).toEqual({ value: '31', label: '31st' });
  });
});
