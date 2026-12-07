import { createHmac, timingSafeEqual } from 'node:crypto';

/** Default allowed clock skew for timestamped webhook signatures. */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

function hmacSha512Hex(secret: string, payload: string | Buffer): string {
  return createHmac('sha512', secret).update(payload).digest('hex');
}

/** Legacy `X-Paystack-Signature`: HMAC-SHA512 of the raw body. */
export function paystackLegacySignature(rawBody: string | Buffer, secret: string): string {
  return hmacSha512Hex(secret, rawBody);
}

/** New `Paystack-Signature`: `<timestamp>.<HMAC-SHA512 of "<timestamp>.<body>">`. */
export function paystackTimestampedSignature(
  rawBody: string | Buffer,
  secret: string,
  timestampSeconds: number,
): string {
  return `${timestampSeconds}.${hmacSha512Hex(secret, `${timestampSeconds}.${rawBody.toString()}`)}`;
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
  secret: string;
  /** `Paystack-Signature` header (timestamped), preferred when present. */
  signature?: string;
  /** Deprecated `X-Paystack-Signature` header. */
  legacySignature?: string;
  toleranceSeconds?: number;
  nowSeconds?: number;
};

/**
 * Verifies a Paystack webhook: prefers the timestamped signature (with a
 * 300-second tolerance by default) and falls back to the legacy header.
 */
export function verifyPaystackWebhook(input: PaystackWebhookVerification): boolean {
  const rawBody = input.rawBody;

  if (input.signature) {
    const separator = input.signature.indexOf('.');
    if (separator <= 0) {
      return false;
    }
    const timestampPart = input.signature.slice(0, separator);
    const signaturePart = input.signature.slice(separator + 1);
    const timestamp = Number(timestampPart);
    if (!Number.isInteger(timestamp)) {
      return false;
    }
    const tolerance = input.toleranceSeconds ?? WEBHOOK_TOLERANCE_SECONDS;
    const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
    if (Math.abs(now - timestamp) > tolerance) {
      return false;
    }
    return timingSafeEqualHex(
      signaturePart,
      hmacSha512Hex(input.secret, `${timestampPart}.${rawBody.toString()}`),
    );
  }

  if (input.legacySignature) {
    return timingSafeEqualHex(
      input.legacySignature,
      paystackLegacySignature(rawBody, input.secret),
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
