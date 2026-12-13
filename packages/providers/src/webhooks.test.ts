import { describe, expect, it } from 'vitest';

import {
  paystackLegacySignature,
  paystackTimestampedSignature,
  timingSafeEqualHex,
  verifyMonoWebhook,
  verifyPaystackWebhook,
} from './index';

const SECRET = 'whsec_test_webhook_secret';
const LEGACY_KEY = 'legacy-account-key-for-tests';
const BODY = JSON.stringify({ event: 'transfer.success', data: { reference: 'ref-1' } });
const NOW = 1_800_000_000;

describe('timingSafeEqualHex', () => {
  it('compares equal hex strings and rejects malformed or unequal ones', () => {
    expect(timingSafeEqualHex('abcdef', 'abcdef')).toBe(true);
    expect(timingSafeEqualHex('abcdef', 'abcdee')).toBe(false);
    expect(timingSafeEqualHex('abc', 'abcd')).toBe(false);
    expect(timingSafeEqualHex('not-hex', 'not-hex')).toBe(false);
    expect(timingSafeEqualHex('', '')).toBe(false);
  });
});

describe('verifyPaystackWebhook', () => {
  it('accepts a valid legacy signature made with the secret key', () => {
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        legacySecret: LEGACY_KEY,
        legacySignature: paystackLegacySignature(BODY, LEGACY_KEY),
      }),
    ).toBe(true);
  });

  it('rejects a legacy signature when no legacy secret is configured', () => {
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        legacySignature: paystackLegacySignature(BODY, SECRET),
      }),
    ).toBe(false);
  });

  it('rejects a tampered body, wrong key or malformed legacy signature', () => {
    const signature = paystackLegacySignature(BODY, LEGACY_KEY);
    const base = { secret: SECRET, legacySecret: LEGACY_KEY };
    expect(
      verifyPaystackWebhook({ ...base, rawBody: `${BODY} `, legacySignature: signature }),
    ).toBe(false);
    expect(
      verifyPaystackWebhook({
        ...base,
        legacySecret: 'other',
        rawBody: BODY,
        legacySignature: signature,
      }),
    ).toBe(false);
    expect(verifyPaystackWebhook({ ...base, rawBody: BODY, legacySignature: 'zzz' })).toBe(false);
  });

  it('formats the new header as t=<ts>,v1=<keyId>:<hex>', () => {
    expect(paystackTimestampedSignature(BODY, SECRET, NOW)).toMatch(
      new RegExp(`^t=${NOW},v1=whk_test:[0-9a-f]{128}$`),
    );
  });

  it('accepts a fresh timestamped signature', () => {
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        signature: paystackTimestampedSignature(BODY, SECRET, NOW),
        nowSeconds: NOW + 10,
      }),
    ).toBe(true);
  });

  it('accepts when any v1 value matches (secret rotation overlap)', () => {
    const good = paystackTimestampedSignature(BODY, SECRET, NOW);
    const stale = paystackTimestampedSignature(BODY, 'whsec_old', NOW, 'whk_old');
    const header = `${stale},${good.split(',')[1]}`;
    expect(
      verifyPaystackWebhook({ rawBody: BODY, secret: SECRET, signature: header, nowSeconds: NOW }),
    ).toBe(true);
  });

  it('rejects a timestamped signature made with another secret or over another body', () => {
    const header = paystackTimestampedSignature(BODY, SECRET, NOW);
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: 'whsec_other',
        signature: header,
        nowSeconds: NOW,
      }),
    ).toBe(false);
    expect(
      verifyPaystackWebhook({
        rawBody: `${BODY} `,
        secret: SECRET,
        signature: header,
        nowSeconds: NOW,
      }),
    ).toBe(false);
  });

  it('rejects an expired or future-dated timestamped signature', () => {
    const header = paystackTimestampedSignature(BODY, SECRET, NOW);
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        signature: header,
        nowSeconds: NOW + 301,
      }),
    ).toBe(false);
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        signature: header,
        nowSeconds: NOW - 301,
      }),
    ).toBe(false);
  });

  it('honours a custom tolerance', () => {
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        signature: paystackTimestampedSignature(BODY, SECRET, NOW),
        nowSeconds: NOW + 400,
        toleranceSeconds: 500,
      }),
    ).toBe(true);
  });

  it('rejects malformed timestamped headers', () => {
    const verify = (signature: string) =>
      verifyPaystackWebhook({ rawBody: BODY, secret: SECRET, signature, nowSeconds: NOW });
    expect(verify('garbage')).toBe(false);
    expect(verify(`v1=whk_test:${'a'.repeat(128)}`)).toBe(false);
    expect(verify(`t=${NOW}`)).toBe(false);
    expect(verify(`t=abc,v1=whk_test:${'a'.repeat(128)}`)).toBe(false);
    expect(verify(`t=${NOW},v1=whk_test:zzzz`)).toBe(false);
    expect(verify(`t=${NOW},v1=nocolon`)).toBe(false);
    expect(verify(`t=${NOW},v1=whk_test:${'a'.repeat(128)}`)).toBe(false);
  });

  it('falls back to the legacy header when the timestamped one does not verify', () => {
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        legacySecret: LEGACY_KEY,
        signature: 'garbage',
        legacySignature: paystackLegacySignature(BODY, LEGACY_KEY),
        nowSeconds: NOW,
      }),
    ).toBe(true);
    expect(verifyPaystackWebhook({ rawBody: BODY, secret: SECRET })).toBe(false);
  });

  it('accepts a Buffer raw body', () => {
    const buffer = Buffer.from(BODY);
    expect(
      verifyPaystackWebhook({
        rawBody: buffer,
        secret: SECRET,
        signature: paystackTimestampedSignature(buffer, SECRET, NOW),
        nowSeconds: NOW,
      }),
    ).toBe(true);
  });
});

describe('verifyMonoWebhook', () => {
  it('accepts the exact secret header', () => {
    expect(verifyMonoWebhook({ header: 'mono-secret', secret: 'mono-secret' })).toBe(true);
  });

  it('rejects a wrong or missing header', () => {
    expect(verifyMonoWebhook({ header: 'wrong', secret: 'mono-secret' })).toBe(false);
    expect(verifyMonoWebhook({ secret: 'mono-secret' })).toBe(false);
    expect(verifyMonoWebhook({ header: 'mono-secret!', secret: 'mono-secret' })).toBe(false);
  });
});
