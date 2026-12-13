import { createHash, createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { ProviderError } from '../ports';
import { DojahVerificationProvider } from './verification';

const APP_ID = 'app_123';
const SECRET_KEY = 'test_sk_abc';
const WEBHOOK_SECRET = 'dojah_webhook_secret';

type Call = { url: string; init?: RequestInit };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function provider(
  respond: (call: Call) => Response | Promise<Response>,
  options: { baseUrl?: string } = {},
) {
  const calls: Call[] = [];
  const instance = new DojahVerificationProvider({
    baseUrl: options.baseUrl ?? 'https://sandbox.dojah.io/',
    appId: APP_ID,
    secretKey: SECRET_KEY,
    webhookSecret: WEBHOOK_SECRET,
    generateReference: () => 'dojah_ref_1',
    fetchImpl: (async (url: string, init?: RequestInit) => {
      const call = { url, init };
      calls.push(call);
      return respond(call);
    }) as unknown as typeof fetch,
  });
  return { instance, calls };
}

const bvnEntity = {
  entity: { bvn: '2*****234567', first_name: 'JOHN', middle_name: 'DOE', last_name: 'MUSA' },
};

describe('DojahVerificationProvider.startKyc', () => {
  it('looks up a BVN with the Dojah auth headers and returns a title-cased legal name', async () => {
    const { instance, calls } = provider(() => jsonResponse(200, bvnEntity));
    const result = await instance.startKyc({
      userId: 'u1',
      identifierType: 'bvn',
      identifier: '22222222222',
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://sandbox.dojah.io/api/v1/kyc/bvn/full?bvn=22222222222');
    expect(calls[0]!.init?.method).toBe('GET');
    expect(calls[0]!.init?.headers).toEqual({ Authorization: SECRET_KEY, AppId: APP_ID });
    expect(result).toEqual({
      reference: 'dojah_ref_1',
      status: 'approved',
      legalName: 'John Doe Musa',
    });
  });

  it('looks up a NIN and tolerates a missing middle name', async () => {
    const { instance, calls } = provider(() =>
      jsonResponse(200, { entity: { first_name: 'AMINA', last_name: 'BELLO' } }),
    );
    const result = await instance.startKyc({
      userId: 'u1',
      identifierType: 'nin',
      identifier: '70123456789',
    });
    expect(calls[0]!.url).toBe('https://sandbox.dojah.io/api/v1/kyc/nin?nin=70123456789');
    expect(result.legalName).toBe('Amina Bello');
    expect(result.status).toBe('approved');
  });

  it('rejects an identifier the provider cannot find (400 / 404 / 422)', async () => {
    for (const status of [400, 404, 422]) {
      const { instance } = provider(() => jsonResponse(status, { error: 'not found' }));
      const result = await instance.startKyc({
        userId: 'u1',
        identifierType: 'bvn',
        identifier: '11111111111',
      });
      expect(result).toEqual({ reference: 'dojah_ref_1', status: 'rejected' });
    }
  });

  it('rejects a 200 response with no entity', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    const result = await instance.startKyc({
      userId: 'u1',
      identifierType: 'bvn',
      identifier: '22222222222',
    });
    expect(result.status).toBe('rejected');
  });

  it('throws a ProviderError for auth, quota and server failures', async () => {
    for (const status of [401, 403, 429, 500, 503]) {
      const { instance } = provider(() => jsonResponse(status, { error: 'x' }));
      await expect(
        instance.startKyc({ userId: 'u1', identifierType: 'bvn', identifier: '22222222222' }),
      ).rejects.toBeInstanceOf(ProviderError);
    }
  });

  it('wraps network failures and unreadable bodies in a ProviderError', async () => {
    const { instance: offline } = provider(() => {
      throw new TypeError('fetch failed');
    });
    await expect(
      offline.startKyc({ userId: 'u1', identifierType: 'bvn', identifier: '22222222222' }),
    ).rejects.toThrow(/unreachable/);

    const { instance: garbled } = provider(() => new Response('<html>', { status: 200 }));
    await expect(
      garbled.startKyc({ userId: 'u1', identifierType: 'nin', identifier: '70123456789' }),
    ).rejects.toBeInstanceOf(ProviderError);
  });

  it('never puts the secret key or identifier into error messages', async () => {
    const { instance } = provider(() => jsonResponse(500, {}));
    const error = await instance
      .startKyc({ userId: 'u1', identifierType: 'bvn', identifier: '22222222222' })
      .catch((e: Error) => e);
    expect((error as Error).message).not.toContain(SECRET_KEY);
    expect((error as Error).message).not.toContain('22222222222');
  });
});

describe('DojahVerificationProvider liveness and status', () => {
  it('leaves liveness pending until the Dojah webhook arrives', async () => {
    const { instance, calls } = provider(() => jsonResponse(200, {}));
    expect(await instance.startLiveness({ reference: 'dojah_ref_1' })).toEqual({
      status: 'pending',
    });
    expect(calls).toHaveLength(0);
  });

  it('reports pending status because results are delivered by webhook', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    expect(await instance.getStatus('dojah_ref_1')).toEqual({
      reference: 'dojah_ref_1',
      status: 'pending',
    });
  });
});

function signed(body: string) {
  return {
    provider: 'dojah',
    rawBody: Buffer.from(body),
    headers: {
      'x-dojah-signature': createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex'),
    },
  };
}

describe('DojahVerificationProvider.handleWebhook', () => {
  it('approves a completed widget run where every step passed', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    const body = JSON.stringify({
      reference_id: 'DJ-92F24FA662',
      verification_status: 'Completed',
      status: true,
      data: { government_data: { status: true }, selfie: { status: true } },
    });
    expect(await instance.handleWebhook(signed(body))).toEqual({
      reference: 'DJ-92F24FA662',
      status: 'approved',
    });
  });

  it('rejects a completed run where any step failed', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    const body = JSON.stringify({
      reference_id: 'DJ-1',
      verification_status: 'Completed',
      data: { government_data: { status: true }, selfie: { status: false } },
    });
    expect((await instance.handleWebhook(signed(body))).status).toBe('rejected');
  });

  it('sends a completed run with no step results to manual review', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    const body = JSON.stringify({ reference_id: 'DJ-2', verification_status: 'Completed' });
    expect((await instance.handleWebhook(signed(body))).status).toBe('in_review');
  });

  it('maps failed and in-progress runs', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    for (const [verification_status, expected] of [
      ['Failed', 'rejected'],
      ['Declined', 'rejected'],
      ['Pending', 'pending'],
      ['In Progress', 'pending'],
    ] as const) {
      const body = JSON.stringify({ reference_id: 'DJ-3', verification_status });
      expect((await instance.handleWebhook(signed(body))).status).toBe(expected);
    }
  });

  it('prefers a reference we sent as metadata over the Dojah reference id', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    const body = JSON.stringify({
      reference_id: 'DJ-4',
      metadata: { reference: 'dojah_ref_1' },
      verification_status: 'Failed',
    });
    expect((await instance.handleWebhook(signed(body))).reference).toBe('dojah_ref_1');
  });

  it('accepts the v2 signature (sha256 of the API secret key)', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    const body = JSON.stringify({ reference_id: 'DJ-5', verification_status: 'Failed' });
    const result = await instance.handleWebhook({
      provider: 'dojah',
      rawBody: body,
      headers: {
        'x-dojah-signature-v2': createHash('sha256').update(SECRET_KEY).digest('hex'),
      },
    });
    expect(result.status).toBe('rejected');
  });

  it('rejects missing, wrong or tampered signatures', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    const body = JSON.stringify({ reference_id: 'DJ-6', verification_status: 'Completed' });
    await expect(
      instance.handleWebhook({ provider: 'dojah', rawBody: body, headers: {} }),
    ).rejects.toThrow(/signature/);
    await expect(
      instance.handleWebhook({
        provider: 'dojah',
        rawBody: body,
        headers: { 'x-dojah-signature': 'abcd' },
      }),
    ).rejects.toThrow(/signature/);
    const good = signed(body);
    await expect(
      instance.handleWebhook({ ...good, rawBody: Buffer.from(`${body} `) }),
    ).rejects.toThrow(/signature/);
  });

  it('rejects payloads that are not JSON or carry no reference', async () => {
    const { instance } = provider(() => jsonResponse(200, {}));
    await expect(instance.handleWebhook(signed('not-json'))).rejects.toThrow(/payload/);
    await expect(instance.handleWebhook(signed('{}'))).rejects.toThrow(/reference/);
  });

  it('refuses webhooks when no webhook secret or key is configured', async () => {
    const bare = new DojahVerificationProvider({ baseUrl: 'https://x.test', appId: 'a' });
    await expect(
      bare.handleWebhook({ provider: 'dojah', rawBody: '{}', headers: {} }),
    ).rejects.toThrow(/signature/);
  });
});
