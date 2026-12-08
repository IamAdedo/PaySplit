import { describe, expect, it } from 'vitest';

import { cyclePeriod } from './index';

describe('cyclePeriod', () => {
  it('returns the first UTC day of the containing month', () => {
    expect(cyclePeriod(new Date('2026-12-25T09:00:00Z'))).toEqual(new Date('2026-12-01T00:00:00Z'));
    expect(cyclePeriod(new Date('2026-01-01T00:00:00Z'))).toEqual(new Date('2026-01-01T00:00:00Z'));
  });
});
