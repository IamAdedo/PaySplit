import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** Default allowed clock skew for timestamped webhook signatures. */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

function hmacSha512Hex(secret: string, payload: string | Buffer): string {
  return createHmac('sha512', secret).update(payload).digest('hex');
}

/** Legacy `X-Paystack-Signature`: HMAC-SHA512 of the raw body. */
export function paystackLegacySignature(rawBody: string | Buffer, secret: string): string {
  return hmacSha512Hex(secret, rawBody);
}

/**
 * New `Paystack-Signature` header: `t=<unix>,v1=<keyId>:<HMAC-SHA512 hex of
 * "<unix>.<body>">`, keyed with the whole `whsec_` signing secret.
 */
export function paystackTimestampedSignature(
  rawBody: string | Buffer,
  secret: string,
  timestampSeconds: number,
  keyId = 'whk_test',
): string {
  const digest = hmacSha512Hex(secret, `${timestampSeconds}.${rawBody.toString()}`);
  return `t=${timestampSeconds},v1=${keyId}:${digest}`;
}

function constantTimeEquals(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

function hexToBuffer(value: string): Buffer | null {
  if (value.length === 0 || value.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(value)) {
    return null;
  }
  return Buffer.from(value, 'hex');
}

/** Constant-time comparison of two hex-encoded signatures. */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufferA = hexToBuffer(a);
  const bufferB = hexToBuffer(b);
  if (bufferA === null || bufferB === null) {
    return false;
  }
  return constantTimeEquals(bufferA, bufferB);
}

export type PaystackWebhookVerification = {
  rawBody: string | Buffer;
  /** Webhook signing secret (`whsec_...`) used for `Paystack-Signature`. */
  secret: string;
  /** Account secret key (`sk_...`) used only for the deprecated legacy header. */
  legacySecret?: string;
  /** `Paystack-Signature` header (`t=<unix>,v1=<keyId>:<hex>`). */
  signature?: string;
  /** Deprecated `X-Paystack-Signature` header. */
  legacySignature?: string;
  toleranceSeconds?: number;
  nowSeconds?: number;
};

function verifyTimestamped(input: PaystackWebhookVerification, header: string): boolean {
  let timestampPart: string | undefined;
  const candidates: string[] = [];
  for (const part of header.split(',')) {
    const separator = part.indexOf('=');
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === 't') {
      timestampPart = value;
    } else if (key === 'v1') {
      candidates.push(value.slice(value.lastIndexOf(':') + 1));
    }
  }
  if (timestampPart === undefined || !/^\d+$/.test(timestampPart) || candidates.length === 0) {
    return false;
  }
  const tolerance = input.toleranceSeconds ?? WEBHOOK_TOLERANCE_SECONDS;
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestampPart)) > tolerance) {
    return false;
  }
  const expected = hmacSha512Hex(input.secret, `${timestampPart}.${input.rawBody.toString()}`);
  return candidates.some((candidate) => timingSafeEqualHex(candidate, expected));
}

/**
 * Verifies a Paystack webhook. The timestamped `Paystack-Signature` is checked
 * first (300-second tolerance by default; any `v1` value may match during a
 * secret rotation). If it is absent or does not verify, the deprecated
 * `X-Paystack-Signature` is accepted when the account secret key is configured.
 */
export function verifyPaystackWebhook(input: PaystackWebhookVerification): boolean {
  if (input.signature && verifyTimestamped(input, input.signature)) {
    return true;
  }
  if (input.legacySignature && input.legacySecret) {
    return timingSafeEqualHex(
      input.legacySignature,
      paystackLegacySignature(input.rawBody, input.legacySecret),
    );
  }
  return false;
}

/**
 * Verifies Mono's webhook: a plain-text shared secret header with no body
 * signature, compared in constant time.
 */
export function verifyMonoWebhook(input: { header?: string; secret: string }): boolean {
  if (!input.header) {
    return false;
  }
  return constantTimeEquals(Buffer.from(input.header), Buffer.from(input.secret));
}

export type DojahWebhookVerification = {
  rawBody: string | Buffer;
  /** `x-dojah-signature`: hex HMAC-SHA256 of the raw body, keyed with the webhook secret. */
  signature?: string;
  /** `x-dojah-signature-v2`: hex SHA-256 of the API secret key (no body involved). */
  signatureV2?: string;
  /** Per-subscription webhook secret (Dojah dashboard > Developers > Webhooks). */
  webhookSecret?: string;
  /** App secret key, used only for the v2 header. */
  secretKey?: string;
};

/** Verifies a Dojah webhook with either signature header (one is enough). */
export function verifyDojahWebhook(input: DojahWebhookVerification): boolean {
  if (input.signature && input.webhookSecret) {
    const expected = createHmac('sha256', input.webhookSecret).update(input.rawBody).digest('hex');
    if (timingSafeEqualHex(input.signature.trim(), expected)) {
      return true;
    }
  }
  if (input.signatureV2 && input.secretKey) {
    const expected = createHash('sha256').update(input.secretKey).digest('hex');
    return timingSafeEqualHex(input.signatureV2.trim(), expected);
  }
  return false;
}
