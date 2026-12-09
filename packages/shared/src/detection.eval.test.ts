import { describe, expect, it } from 'vitest';

import { detectionTier, RulesDetector } from './index';
import type { CandidateTx, UserIncomeContext } from './index';

// Synthetic 300-item labeled set (150 salary / 150 non-salary). The LLM tier
// evaluation runs when a live provider key is configured; this gate covers the
// rules tier of the composite detector.
const context: UserIncomeContext = {
  expectedKobo: 60_000_000,
  paydayDay: 25,
  windowDays: 4,
  knownPayerFingerprints: ['acme corp'],
  previousMonthFingerprints: ['acme corp'],
};

const NON_SALARY_NARRATIONS = [
  'REFUND FROM SHOPRITE',
  'TRANSFER from MUM CHINYERE',
  'BETTING WIN BET9JA',
  'POS REVERSAL',
  'LOAN DISBURSEMENT LENDERPLC',
  'BONUS PAYMENT ACME CORP',
];

function buildDataset(): Array<{ tx: CandidateTx; salary: boolean }> {
  const items: Array<{ tx: CandidateTx; salary: boolean }> = [];

  for (let index = 0; index < 150; index += 1) {
    items.push({
      salary: true,
      tx: {
        id: `salary-${index}`,
        amountKobo: 54_000_000 + index * 79_000,
        type: 'credit',
        narration: `SALARY PAYMENT FROM ACME CORP ${index}`,
        postedAt: `2026-12-${String(24 + (index % 4)).padStart(2, '0')}T09:00:00Z`,
      },
    });
  }

  for (let index = 0; index < 150; index += 1) {
    items.push({
      salary: false,
      tx: {
        id: `other-${index}`,
        amountKobo: 1_000_000 + index * 500_000,
        type: 'credit',
        narration: NON_SALARY_NARRATIONS[index % NON_SALARY_NARRATIONS.length]!,
        postedAt: `2026-12-${String(5 + (index % 10)).padStart(2, '0')}T09:00:00Z`,
      },
    });
  }

  return items;
}

describe('detection evaluation gate (F4)', () => {
  it('meets ≥ 0.98 High-tier precision on the 300-item labeled set', async () => {
    const detector = new RulesDetector();
    const dataset = buildDataset();
    expect(dataset).toHaveLength(300);

    let highTrue = 0;
    let highFalse = 0;
    for (const item of dataset) {
      const result = await detector.score(item.tx, context);
      if (detectionTier(result, context) !== 'high') {
        continue;
      }
      if (item.salary) {
        highTrue += 1;
      } else {
        highFalse += 1;
      }
    }

    expect(highTrue).toBeGreaterThan(0);
    const precision = highTrue / (highTrue + highFalse);
    expect(precision).toBeGreaterThanOrEqual(0.98);
  });
});
