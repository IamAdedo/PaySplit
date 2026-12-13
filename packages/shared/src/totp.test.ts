import { describe, expect, it } from 'vitest';

import { base32Decode, base32Encode, generateTotpSecret, totpCode, verifyTotp } from './index';

// RFC 6238 test secret: ASCII "12345678901234567890".
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // RFC 6238 test vector (public)

describe('base32', () => {
  it('matches RFC 4648 vectors', () => {
    const vectors: Array<[string, string]> = [
      ['f', 'MY'],
      ['fo', 'MZXQ'],
      ['foo', 'MZXW6'],
      ['foob', 'MZXW6YQ'],
      ['fooba', 'MZXW6YTB'],
      ['foobar', 'MZXW6YTBOI'],
    ];
    for (const [plain, encoded] of vectors) {
      expect(base32Encode(Buffer.from(plain))).toBe(encoded);
      expect(base32Decode(encoded).toString()).toBe(plain);
    }
  });

  it('ignores padding when decoding and rejects invalid characters', () => {
    expect(base32Decode('MZXW6===').toString()).toBe('foo');
    expect(() => base32Decode('MZXW6!')).toThrow(/invalid base32/);
  });

  it('generates 160-bit secrets by default', () => {
    expect(base32Decode(generateTotpSecret()).length).toBe(20);
    expect(base32Decode(generateTotpSecret(10)).length).toBe(10);
  });
});

describe('totp', () => {
  it('matches the RFC 6238 SHA-1 vectors', () => {
    const vectors: Array<[number, string]> = [
      [59_000, '94287082'],
      [1_111_111_109_000, '07081804'],
      [1_111_111_111_000, '14050471'],
      [1_234_567_890_000, '89005924'],
      [2_000_000_000_000, '69279037'],
    ];
    for (const [timestampMs, expected] of vectors) {
      expect(totpCode(RFC_SECRET, timestampMs, { digits: 8 })).toBe(expected);
    }
  });

  it('verifies codes within the window and rejects stale or malformed ones', () => {
    const now = 1_234_567_890_000;
    const code = totpCode(RFC_SECRET, now);
    expect(verifyTotp(RFC_SECRET, code, now)).toBe(true);
    expect(verifyTotp(RFC_SECRET, code, now + 30_000)).toBe(true);
    expect(verifyTotp(RFC_SECRET, code, now + 90_000)).toBe(false);
    expect(verifyTotp(RFC_SECRET, code, now + 90_000, 3)).toBe(true);
    expect(verifyTotp(RFC_SECRET, 'abcdef', now)).toBe(false);
    expect(verifyTotp(RFC_SECRET, '000000', now)).toBe(false);
  });
});
