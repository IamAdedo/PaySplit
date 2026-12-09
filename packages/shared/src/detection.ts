export type CandidateTx = {
  id: string;
  amountKobo: number;
  type: 'credit';
  narration: string;
  postedAt: string;
};

export type UserIncomeContext = {
  expectedKobo: number;
  paydayDay: number;
  windowDays: number;
  knownPayerFingerprints: string[];
};

export type DetectionResult = {
  isSalary: boolean;
  confidence: number;
  payer?: string;
  period?: string;
  reasons: string[];
};

/** Layered salary detection interface (PRD §8.2). */
export interface SalaryDetector {
  score(tx: CandidateTx, context: UserIncomeContext): Promise<DetectionResult>;
}

/** Default amount tolerance around the expected salary: ±15%. */
export const AMOUNT_TOLERANCE_BPS = 1500;

/**
 * Layer 1 (v1): a credit posted inside the user-declared payday window is a
 * salary candidate. It never overrides the balance check before debiting.
 */
export class PaydayWindowDetector implements SalaryDetector {
  async score(tx: CandidateTx, context: UserIncomeContext): Promise<DetectionResult> {
    const posted = new Date(tx.postedAt);
    if (Number.isNaN(posted.getTime())) {
      return { isSalary: false, confidence: 0, reasons: ['invalid posted date'] };
    }
    if (tx.amountKobo <= 0) {
      return { isSalary: false, confidence: 0, reasons: ['non-positive amount'] };
    }

    const distance = Math.abs(posted.getUTCDate() - context.paydayDay);
    if (distance > context.windowDays) {
      return {
        isSalary: false,
        confidence: 0,
        reasons: [`posted ${distance} days outside the payday window`],
      };
    }

    const withinTolerance =
      Math.abs(tx.amountKobo - context.expectedKobo) * 10_000 <=
      context.expectedKobo * AMOUNT_TOLERANCE_BPS;

    return {
      isSalary: true,
      confidence: withinTolerance ? 0.7 : 0.5,
      period: posted.toISOString().slice(0, 7),
      reasons: [
        `within payday window (±${context.windowDays} days)`,
        withinTolerance ? 'amount within ±15% of expected' : 'amount outside ±15% of expected',
      ],
    };
  }
}
