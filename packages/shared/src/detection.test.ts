import { describe, expect, it } from 'vitest';

import {
  detectionTier,
  normalizePayerFingerprint,
  PaydayWindowDetector,
  RulesDetector,
} from './index';
import type { CandidateTx, UserIncomeContext } from './index';

const detector = new PaydayWindowDetector();

const context: UserIncomeContext = {
  expectedKobo: 60_000_000,
  paydayDay: 25,
  windowDays: 3,
  knownPayerFingerprints: [],
};

function tx(overrides: Partial<CandidateTx> = {}): CandidateTx {
  return {
    id: 'tx-1',
    amountKobo: 60_000_000,
    type: 'credit',
    narration: 'SALARY PAYMENT',
    postedAt: '2026-12-25T09:00:00Z',
    ...overrides,
  };
}

describe('PaydayWindowDetector (Layer 1)', () => {
  it('accepts a credit inside the payday window with a matching amount', async () => {
    const result = await detector.score(tx(), context);
    expect(result.isSalary).toBe(true);
    expect(result.confidence).toBe(0.7);
    expect(result.period).toBe('2026-12');
    expect(result.reasons).toContain('amount within ±15% of expected');
  });

  it('accepts but lowers confidence when the amount is outside tolerance', async () => {
    const result = await detector.score(tx({ amountKobo: 20_000_000 }), context);
    expect(result.isSalary).toBe(true);
    expect(result.confidence).toBe(0.5);
  });

  it('rejects a credit outside the payday window', async () => {
    const result = await detector.score(tx({ postedAt: '2026-12-10T09:00:00Z' }), context);
    expect(result.isSalary).toBe(false);
    expect(result.confidence).toBe(0);
  });

  it('rejects non-positive amounts', async () => {
    expect((await detector.score(tx({ amountKobo: 0 }), context)).isSalary).toBe(false);
  });

  it('rejects invalid dates', async () => {
    const result = await detector.score(tx({ postedAt: 'not-a-date' }), context);
    expect(result.isSalary).toBe(false);
    expect(result.reasons).toContain('invalid posted date');
  });
});

describe('normalizePayerFingerprint', () => {
  it('keeps meaningful lowercase words and drops digits, punctuation and stop words', () => {
    expect(normalizePayerFingerprint('TRANSFER from ACME Corp 12345')).toBe('acme corp');
    expect(normalizePayerFingerprint('NIP/Salary Payment/Ref 999')).toBe('');
    expect(normalizePayerFingerprint('')).toBe('');
  });
});

describe('RulesDetector (Layer 1.5)', () => {
  const rulesDetector = new RulesDetector();
  const rulesContext: UserIncomeContext = {
    expectedKobo: 60_000_000,
    paydayDay: 25,
    windowDays: 4,
    knownPayerFingerprints: ['acme corp'],
    previousMonthFingerprints: ['acme corp'],
  };

  it('scores a known, recurring payer at the top', async () => {
    const result = await rulesDetector.score(
      tx({ narration: 'TRANSFER from ACME Corp' }),
      rulesContext,
    );
    expect(result.confidence).toBe(1);
    expect(result.isSalary).toBe(true);
    expect(result.payer).toBe('acme corp');
    expect(detectionTier(result, rulesContext)).toBe('high');
  });

  it('scores a new payer as medium', async () => {
    const result = await rulesDetector.score(
      tx({ narration: 'TRANSFER from NEW EMPLOYER' }),
      rulesContext,
    );
    expect(result.confidence).toBe(0.7);
    expect(detectionTier(result, rulesContext)).toBe('medium');
  });

  it('scores an out-of-window, mismatched credit as low', async () => {
    const result = await rulesDetector.score(
      tx({ amountKobo: 5_000_000, postedAt: '2026-12-05T09:00:00Z' }),
      rulesContext,
    );
    expect(result.isSalary).toBe(false);
    expect(detectionTier(result, rulesContext)).toBe('low');
  });

  it('handles zero expected salary and custom minimums', async () => {
    const custom = new RulesDetector({ minimumKobo: 1_000_000 });
    const result = await custom.score(
      tx({ amountKobo: 500_000, narration: 'TRANSFER from ACME Corp' }),
      {
        ...rulesContext,
        expectedKobo: 0,
      },
    );
    expect(result.confidence).toBe(0.85);
  });

  it('falls back to the detector window when the context window is zero', async () => {
    const result = await rulesDetector.score(tx({ postedAt: '2026-12-28T09:00:00Z' }), {
      ...rulesContext,
      windowDays: 0,
    });
    expect(result.reasons).toContain('within_payday_window:matched');
  });

  it('rejects invalid dates', async () => {
    expect((await rulesDetector.score(tx({ postedAt: 'nope' }), rulesContext)).isSalary).toBe(
      false,
    );
  });

  it('omits the payer when the narration has no meaningful words', async () => {
    const result = await rulesDetector.score(tx({ narration: 'NIP transfer 123' }), rulesContext);
    expect(result.payer).toBeUndefined();
  });

  it('treats missing recurrence data as no recurrence', async () => {
    const result = await rulesDetector.score(tx({ narration: 'TRANSFER from ACME Corp' }), {
      ...rulesContext,
      previousMonthFingerprints: undefined,
    });
    expect(result.confidence).toBe(0.9);
    expect(result.reasons).toContain('recurring_payer:missed');
  });
});
