import { describe, expect, it } from 'vitest';

import {
  buildNarrationPrompt,
  CompositeDetector,
  LlmNarrationScorer,
  RulesDetector,
} from './index';
import type { CandidateTx, LlmCompletionProvider, UserIncomeContext } from './index';

const context: UserIncomeContext = {
  expectedKobo: 60_000_000,
  paydayDay: 25,
  windowDays: 4,
  knownPayerFingerprints: ['acme corp'],
  previousMonthFingerprints: ['acme corp'],
};

const tx: CandidateTx = {
  id: 'tx-1',
  amountKobo: 60_000_000,
  type: 'credit',
  narration: 'SALARY PAYMENT FROM ACME CORP',
  postedAt: '2026-12-25T09:00:00Z',
};

function fakeLlm(handler: () => Promise<{ text: string; model: string }>): LlmCompletionProvider {
  return { complete: handler };
}

describe('buildNarrationPrompt', () => {
  it('redacts identifiers from the narration', () => {
    const prompt = buildNarrationPrompt({ ...tx, narration: 'SALARY 0123456789' }, context);
    expect(prompt).toContain('[ACCOUNT]');
    expect(prompt).not.toContain('0123456789');
  });
});

describe('LlmNarrationScorer (F4)', () => {
  const rules = new RulesDetector();

  it('uses valid, schema-conforming LLM JSON', async () => {
    const scorer = new LlmNarrationScorer({
      llm: fakeLlm(async () => ({
        text: JSON.stringify({ isSalary: true, confidence: 0.95, reasons: ['regular employer'] }),
        model: 'fake',
      })),
      fallback: rules,
    });
    const result = await scorer.score(tx, context);
    expect(result.confidence).toBe(0.95);
    expect(result.isSalary).toBe(true);
    expect(result.reasons).toContain('llm');
  });

  it('defaults missing reasons to an empty list', async () => {
    const scorer = new LlmNarrationScorer({
      llm: fakeLlm(async () => ({
        text: JSON.stringify({ isSalary: true, confidence: 0.9 }),
        model: 'fake',
      })),
      fallback: rules,
    });
    expect((await scorer.score(tx, context)).reasons).toEqual(['llm']);
  });

  it('falls back to rules on invalid JSON or schema mismatch', async () => {
    const fallbackResult = await rules.score(tx, context);
    for (const text of ['not json', JSON.stringify({ isSalary: 'yes', confidence: 0.9 })]) {
      const scorer = new LlmNarrationScorer({
        llm: fakeLlm(async () => ({ text, model: 'fake' })),
        fallback: rules,
      });
      expect(await scorer.score(tx, context)).toEqual(fallbackResult);
    }
  });

  it('falls back to rules on provider error', async () => {
    const scorer = new LlmNarrationScorer({
      llm: fakeLlm(async () => {
        throw new Error('provider down');
      }),
      fallback: rules,
    });
    expect(await scorer.score(tx, context)).toEqual(await rules.score(tx, context));
  });

  it('falls back to rules after the timeout', async () => {
    const scorer = new LlmNarrationScorer({
      llm: fakeLlm(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({ text: '{"isSalary":true,"confidence":1,"reasons":[]}', model: 'slow' }),
              50,
            ),
          ),
      ),
      fallback: rules,
      timeoutMs: 5,
    });
    expect((await scorer.score(tx, context)).confidence).toBe(
      (await rules.score(tx, context)).confidence,
    );
  });
});

describe('CompositeDetector', () => {
  const rules = new RulesDetector();

  it('keeps the rules score as a floor when the LLM scores lower', async () => {
    const llm = {
      score: async () => ({ isSalary: true, confidence: 0.2, reasons: ['llm unsure'] }),
    };
    const composite = new CompositeDetector({ rules, llm, llmWeight: 0.3 });
    expect((await composite.score(tx, context)).confidence).toBe(1);
  });

  it('lets the LLM raise a low rules score', async () => {
    const lowTx: CandidateTx = {
      ...tx,
      amountKobo: 5_000_000,
      narration: 'TRANSFER from NEW EMPLOYER',
      postedAt: '2026-12-05T09:00:00Z',
    };
    const rulesConfidence = (await rules.score(lowTx, context)).confidence;
    const llm = {
      score: async () => ({ isSalary: true, confidence: 1, reasons: ['llm says salary'] }),
    };
    const composite = new CompositeDetector({ rules, llm });
    const result = await composite.score(lowTx, context);
    expect(result.confidence).toBeGreaterThan(rulesConfidence);
    expect(result.reasons).toContain('llm says salary');
  });
});
