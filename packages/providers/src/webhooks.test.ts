import { describe, expect, it } from 'vitest';

import {
  paystackLegacySignature,
  paystackTimestampedSignature,
  timingSafeEqualHex,
  verifyMonoWebhook,
  verifyPaystackWebhook,
} from './index';

const SECRET = 'sk_test_webhook_secret';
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
  it('accepts a valid legacy signature', () => {
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        legacySignature: paystackLegacySignature(BODY, SECRET),
      }),
    ).toBe(true);
  });

  it('rejects a tampered body, wrong secret or malformed legacy signature', () => {
    const signature = paystackLegacySignature(BODY, SECRET);
    expect(
      verifyPaystackWebhook({ rawBody: `${BODY} `, secret: SECRET, legacySignature: signature }),
    ).toBe(false);
    expect(
      verifyPaystackWebhook({ rawBody: BODY, secret: 'other', legacySignature: signature }),
    ).toBe(false);
    expect(verifyPaystackWebhook({ rawBody: BODY, secret: SECRET, legacySignature: 'zzz' })).toBe(
      false,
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

  it('rejects an expired timestamped signature', () => {
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        signature: paystackTimestampedSignature(BODY, SECRET, NOW),
        nowSeconds: NOW + 301,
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

  it('rejects malformed timestamped signatures', () => {
    expect(verifyPaystackWebhook({ rawBody: BODY, secret: SECRET, signature: 'no-dot' })).toBe(
      false,
    );
    expect(
      verifyPaystackWebhook({ rawBody: BODY, secret: SECRET, signature: 'abc.deadbeef' }),
    ).toBe(false);
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        signature: `${NOW}.deadbeef`,
        nowSeconds: NOW,
      }),
    ).toBe(false);
  });

  it('prefers the timestamped signature and falls back when absent', () => {
    expect(
      verifyPaystackWebhook({
        rawBody: BODY,
        secret: SECRET,
        signature: paystackTimestampedSignature(BODY, SECRET, NOW),
        legacySignature: 'irrelevant',
        nowSeconds: NOW,
      }),
    ).toBe(true);
    expect(verifyPaystackWebhook({ rawBody: BODY, secret: SECRET })).toBe(false);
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
