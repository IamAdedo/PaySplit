import { paystackLegacySignature, paystackTimestampedSignature } from '@paysplit/providers';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createTestContext, destroyTestContext, resetTestState } from './test-app';
import type { TestContext } from './test-app';

const PAYSTACK_SECRET = 'test-paystack-webhook-secret';
const MONO_SECRET = 'test-mono-webhook-secret';

let context: TestContext;

type Receipt = { data: { received: boolean; duplicate: boolean } };

async function sendPaystack(
  rawBody: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; body?: Receipt }> {
  const response = await context.fastify.inject({
    method: 'POST',
    url: '/v1/webhooks/paystack',
    payload: rawBody,
    headers: { 'content-type': 'application/json', ...headers },
  });
  return {
    status: response.statusCode,
    body: response.body ? (JSON.parse(response.body) as Receipt) : undefined,
  };
}

async function sendMono(
  rawBody: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; body?: Receipt }> {
  const response = await context.fastify.inject({
    method: 'POST',
    url: '/v1/webhooks/mono',
    payload: rawBody,
    headers: { 'content-type': 'application/json', ...headers },
  });
  return {
    status: response.statusCode,
    body: response.body ? (JSON.parse(response.body) as Receipt) : undefined,
  };
}

function timestamped(rawBody: string): string {
  return paystackTimestampedSignature(rawBody, PAYSTACK_SECRET, Math.floor(Date.now() / 1000));
}

beforeAll(async () => {
  context = await createTestContext();
}, 60_000);

afterAll(async () => {
  if (context) {
    await destroyTestContext(context);
  }
});

beforeEach(async () => {
  await resetTestState(context);
});

describe('Paystack webhook receiver (§11.2)', () => {
  const rawBody = JSON.stringify({ event: 'transfer.success', data: { reference: 'trf_1' } });

  it('stores a validly signed event without processing it', async () => {
    const response = await sendPaystack(rawBody, { 'paystack-signature': timestamped(rawBody) });
    expect(response.status).toBe(200);
    expect(response.body?.data).toEqual({ received: true, duplicate: false });

    const events = await context.prisma.providerEvent.findMany();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      provider: 'paystack',
      eventType: 'transfer.success',
      signatureValid: true,
      processedAt: null,
    });
  });

  it('acknowledges duplicates without storing them twice', async () => {
    const signature = timestamped(rawBody);
    expect((await sendPaystack(rawBody, { 'paystack-signature': signature })).status).toBe(200);
    const duplicate = await sendPaystack(rawBody, { 'paystack-signature': signature });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body?.data).toEqual({ received: true, duplicate: true });
    expect(await context.prisma.providerEvent.count()).toBe(1);
  });

  it('rejects a tampered body', async () => {
    const response = await sendPaystack(`${rawBody} `, {
      'paystack-signature': timestamped(rawBody),
    });
    expect(response.status).toBe(401);
    expect(await context.prisma.providerEvent.count()).toBe(0);
  });

  it('rejects an expired timestamp', async () => {
    const stale = paystackTimestampedSignature(
      rawBody,
      PAYSTACK_SECRET,
      Math.floor(Date.now() / 1000) - 400,
    );
    expect((await sendPaystack(rawBody, { 'paystack-signature': stale })).status).toBe(401);
  });

  it('falls back to the legacy signature header', async () => {
    const response = await sendPaystack(rawBody, {
      'x-paystack-signature': paystackLegacySignature(rawBody, PAYSTACK_SECRET),
    });
    expect(response.status).toBe(200);
    expect((await sendPaystack(rawBody)).status).toBe(401);
  });

  it('rejects non-JSON bodies', async () => {
    const response = await sendPaystack('not-json', {
      'x-paystack-signature': paystackLegacySignature('not-json', PAYSTACK_SECRET),
    });
    expect(response.status).toBe(400);
  });

  it('stores distinct events that share a reference', async () => {
    const success = JSON.stringify({ event: 'transfer.success', data: { reference: 'trf_1' } });
    const reversed = JSON.stringify({ event: 'transfer.reversed', data: { reference: 'trf_1' } });
    await sendPaystack(success, { 'paystack-signature': timestamped(success) });
    await sendPaystack(reversed, { 'paystack-signature': timestamped(reversed) });
    expect(await context.prisma.providerEvent.count()).toBe(2);
  });

  it('verifies the exact raw bytes, not a re-serialized payload', async () => {
    const pretty = JSON.stringify(
      { event: 'charge.success', data: { reference: 'chg_1' } },
      null,
      2,
    );
    const response = await sendPaystack(pretty, { 'paystack-signature': timestamped(pretty) });
    expect(response.status).toBe(200);
  });
});

describe('Mono webhook receiver (§11.2)', () => {
  const rawBody = JSON.stringify({
    event: 'mono.events.account_updated',
    data: { account: { _id: 'acc_1' } },
  });

  it('stores an authenticated trigger event', async () => {
    const response = await sendMono(rawBody, { 'mono-webhook-secret': MONO_SECRET });
    expect(response.status).toBe(200);
    expect(response.body?.data).toEqual({ received: true, duplicate: false });
    const event = await context.prisma.providerEvent.findFirstOrThrow();
    expect(event.provider).toBe('mono');
    expect(event.eventType).toBe('mono.events.account_updated');
  });

  it('rejects a wrong or missing secret', async () => {
    expect((await sendMono(rawBody, { 'mono-webhook-secret': 'wrong' })).status).toBe(401);
    expect((await sendMono(rawBody)).status).toBe(401);
  });

  it('deduplicates identical deliveries', async () => {
    await sendMono(rawBody, { 'mono-webhook-secret': MONO_SECRET });
    const duplicate = await sendMono(rawBody, { 'mono-webhook-secret': MONO_SECRET });
    expect(duplicate.body?.data).toEqual({ received: true, duplicate: true });
    expect(await context.prisma.providerEvent.count()).toBe(1);
  });
});
