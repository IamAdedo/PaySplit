import { z } from 'zod';

import type { CandidateTx, DetectionResult, SalaryDetector, UserIncomeContext } from './detection';
import { redactPII } from './redaction';

/**
 * Minimal structural LLM contract. `packages/providers` implements it without
 * `packages/shared` depending on providers (no cycle).
 */
export type LlmCompletionProvider = {
  complete(input: {
    system?: string;
    prompt: string;
    maxTokens?: number;
  }): Promise<{ text: string; model: string }>;
};

export const LLM_TIMEOUT_MS = 3_000;

const SYSTEM_PROMPT =
  'You score bank credit narrations for a Nigerian salary-splitting app. ' +
  'Reply with JSON only: {"isSalary": boolean, "confidence": number between 0 and 1, "reasons": string[]}. ' +
  'A false positive moves real money, so be conservative.';

const llmScoreSchema = z.object({
  isSalary: z.boolean(),
  confidence: z.number().min(0).max(1),
  reasons: z.array(z.string()).default([]),
});

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      setTimeout(() => reject(new Error('LLM request timed out')), timeoutMs);
    }),
  ]);
}

/** Prompt containing only redacted narration, amount, date and expectations. */
export function buildNarrationPrompt(tx: CandidateTx, context: UserIncomeContext): string {
  return [
    `Narration: ${redactPII(tx.narration)}`,
    `Amount (kobo): ${tx.amountKobo}`,
    `Posted at: ${tx.postedAt}`,
    `Expected salary (kobo): ${context.expectedKobo}`,
    `Payday day: ${context.paydayDay} (window ±${context.windowDays} days)`,
    'Is this a salary credit? Reply with the JSON object only.',
  ].join('\n');
}

/**
 * Layer 1.5 LLM scorer (PRD §8.5). It never throws: a timeout (>3s by
 * default), a provider error, or schema-invalid output falls back to rules.
 */
export class LlmNarrationScorer implements SalaryDetector {
  private readonly llm: LlmCompletionProvider;
  private readonly fallback: SalaryDetector;
  private readonly timeoutMs: number;

  constructor(options: {
    llm: LlmCompletionProvider;
    fallback: SalaryDetector;
    timeoutMs?: number;
  }) {
    this.llm = options.llm;
    this.fallback = options.fallback;
    this.timeoutMs = options.timeoutMs ?? LLM_TIMEOUT_MS;
  }

  async score(tx: CandidateTx, context: UserIncomeContext): Promise<DetectionResult> {
    try {
      const completion = await withTimeout(
        this.llm.complete({
          system: SYSTEM_PROMPT,
          prompt: buildNarrationPrompt(tx, context),
          maxTokens: 200,
        }),
        this.timeoutMs,
      );
      const parsed = llmScoreSchema.safeParse(safeJsonParse(completion.text));
      if (!parsed.success) {
        return this.fallback.score(tx, context);
      }
      return {
        isSalary: parsed.data.isSalary,
        confidence: parsed.data.confidence,
        period: tx.postedAt.slice(0, 7),
        reasons: ['llm', ...parsed.data.reasons],
      };
    } catch {
      return this.fallback.score(tx, context);
    }
  }
}

/**
 * Weighted blend of rules and LLM with the rules score as a floor (PRD §8.2,
 * §8.5). The LLM can raise or lower the weighted score but never below rules.
 */
export class CompositeDetector implements SalaryDetector {
  private readonly rules: SalaryDetector;
  private readonly llm: SalaryDetector;
  private readonly llmWeight: number;

  constructor(options: { rules: SalaryDetector; llm: SalaryDetector; llmWeight?: number }) {
    this.rules = options.rules;
    this.llm = options.llm;
    this.llmWeight = options.llmWeight ?? 0.3;
  }

  async score(tx: CandidateTx, context: UserIncomeContext): Promise<DetectionResult> {
    const rulesResult = await this.rules.score(tx, context);
    const llmResult = await this.llm.score(tx, context);

    const blended =
      rulesResult.confidence * (1 - this.llmWeight) + llmResult.confidence * this.llmWeight;
    const confidence = Math.max(rulesResult.confidence, blended);

    return {
      isSalary: confidence >= 0.5,
      confidence: Number(confidence.toFixed(2)),
      payer: rulesResult.payer,
      period: rulesResult.period,
      reasons: [...rulesResult.reasons, ...llmResult.reasons],
    };
  }
}
