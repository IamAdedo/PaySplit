import { z } from 'zod';

/** BVN or NIN submission (PRD v2 FR-04): one identifier, user-chosen. */
export const kycVerifySchema = z.object({
  identifierType: z.enum(['bvn', 'nin']),
  identifier: z.string().regex(/^\d{11}$/, 'identifier must be 11 digits'),
});

export type KycVerifyInput = z.infer<typeof kycVerifySchema>;

export const kycLivenessSchema = z.object({
  reference: z.string().min(1, 'reference is required'),
});

export type KycLivenessInput = z.infer<typeof kycLivenessSchema>;

function nameTokens(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter((token) => token.length > 0),
  );
}

/**
 * Token-overlap similarity between two person names, in `[0, 1]`.
 * Order-insensitive and case/punctuation-insensitive.
 */
export function nameSimilarity(a: string, b: string): number {
  const tokensA = nameTokens(a);
  const tokensB = nameTokens(b);
  if (tokensA.size === 0 || tokensB.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) {
      shared += 1;
    }
  }
  return shared / Math.max(tokensA.size, tokensB.size);
}
