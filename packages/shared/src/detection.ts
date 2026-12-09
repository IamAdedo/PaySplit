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
  /** Payer fingerprints seen in the previous month (recurrence signal). */
  previousMonthFingerprints?: string[];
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

export type DetectionTier = 'high' | 'medium' | 'low';

export type RuleSignal = { name: string; weight: number; matched: boolean };

const PAYER_STOP_WORDS = new Set([
  'transfer',
  'from',
  'to',
  'via',
  'nip',
  'payment',
  'salary',
  'credit',
  'txn',
  'ref',
  'trf',
]);

/** Normalizes a narration into a payer fingerprint (lowercase words only). */
export function normalizePayerFingerprint(narration: string): string {
  return narration
    .toLowerCase()
    .replace(/[0-9]+/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0 && !PAYER_STOP_WORDS.has(token))
    .join(' ');
}

function withinTolerance(amountKobo: number, expectedKobo: number, toleranceBps: number): boolean {
  if (expectedKobo <= 0) {
    return amountKobo > 0;
  }
  return Math.abs(amountKobo - expectedKobo) * 10_000 <= expectedKobo * toleranceBps;
}

/**
 * Layer 1.5 (v1.5): pure weighted scoring over credit type, amount tolerance,
 * payday window, payer fingerprint and recurrence (PRD §8.3).
 */
export class RulesDetector implements SalaryDetector {
  private readonly minimumKobo: number;
  private readonly amountToleranceBps: number;
  private readonly windowDays: number;

  constructor(
    options: { minimumKobo?: number; amountToleranceBps?: number; windowDays?: number } = {},
  ) {
    this.minimumKobo = options.minimumKobo ?? 0;
    this.amountToleranceBps = options.amountToleranceBps ?? AMOUNT_TOLERANCE_BPS;
    this.windowDays = options.windowDays ?? 4;
  }

  async score(tx: CandidateTx, context: UserIncomeContext): Promise<DetectionResult> {
    const posted = new Date(tx.postedAt);
    if (Number.isNaN(posted.getTime())) {
      return { isSalary: false, confidence: 0, reasons: ['invalid posted date'] };
    }

    const fingerprint = normalizePayerFingerprint(tx.narration);
    const payerKnown =
      fingerprint.length > 0 && context.knownPayerFingerprints.includes(fingerprint);
    const recurring =
      fingerprint.length > 0 && (context.previousMonthFingerprints ?? []).includes(fingerprint);
    const windowDays = context.windowDays > 0 ? context.windowDays : this.windowDays;

    const signals: RuleSignal[] = [
      {
        name: 'amount_above_minimum',
        weight: 0.15,
        matched: tx.amountKobo > 0 && tx.amountKobo >= this.minimumKobo,
      },
      {
        name: 'amount_within_tolerance',
        weight: 0.3,
        matched: withinTolerance(tx.amountKobo, context.expectedKobo, this.amountToleranceBps),
      },
      {
        name: 'within_payday_window',
        weight: 0.25,
        matched: Math.abs(posted.getUTCDate() - context.paydayDay) <= windowDays,
      },
      { name: 'payer_known', weight: 0.2, matched: payerKnown },
      { name: 'recurring_payer', weight: 0.1, matched: recurring },
    ];

    const confidence = signals
      .filter((signal) => signal.matched)
      .reduce((total, signal) => total + signal.weight, 0);

    return {
      isSalary: confidence >= 0.5,
      confidence: Number(confidence.toFixed(2)),
      ...(fingerprint.length > 0 ? { payer: fingerprint } : {}),
      period: posted.toISOString().slice(0, 7),
      reasons: signals.map((signal) => `${signal.name}:${signal.matched ? 'matched' : 'missed'}`),
    };
  }
}

/**
 * Maps a detection result to the PRD confidence tiers: High needs both a high
 * score and a payer the user has already confirmed.
 */
export function detectionTier(result: DetectionResult, context: UserIncomeContext): DetectionTier {
  if (!result.isSalary) {
    return 'low';
  }
  const payerKnown =
    result.payer !== undefined && context.knownPayerFingerprints.includes(result.payer);
  return result.confidence >= 0.9 && payerKnown ? 'high' : 'medium';
}
