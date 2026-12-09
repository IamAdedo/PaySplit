import { describe, expect, it } from 'vitest';

import { PaydayWindowDetector } from './index';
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
