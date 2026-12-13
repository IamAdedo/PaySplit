import { createServer } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

import { verifyMonoWebhook, verifyPaystackWebhook } from '@paysplit/providers';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from './index';

type Received = { headers: IncomingHttpHeaders; body: string };

type Receiver = {
  url: string;
  received: Received[];
  close: () => Promise<void>;
};

async function startReceiver(): Promise<Receiver> {
  const received: Received[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      received.push({
        headers: request.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      });
      response.writeHead(200);
      response.end('ok');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${address.port}/webhook`,
    received,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

let app: FastifyInstance;
let receiver: Receiver;

async function call<T = Record<string, unknown>>(
  method: 'GET' | 'POST',
  url: string,
  payload?: unknown,
): Promise<{ status: number; body: T }> {
  const response = await app.inject(
    payload === undefined ? { method, url } : { method, url, payload: payload as object },
  );
  return { status: response.statusCode, body: response.json() as T };
}

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  receiver = await startReceiver();
});

afterAll(async () => {
  await app.close();
  await receiver.close();
});

beforeEach(async () => {
  await call('POST', '/__admin/reset');
  await call('POST', '/__admin/webhook-target', {
    url: receiver.url,
    paystack_secret: 'ps_secret',
    mono_secret: 'mono_secret',
  });
  receiver.received.length = 0;
});

describe('health and admin', () => {
  it('reports health', async () => {
    const { status, body } = await call<{ status: string; service: string }>('GET', '/health');
    expect(status).toBe(200);
    expect(body).toEqual({ status: 'ok', service: 'fake-provider' });
  });

  it('exposes and updates the scenario', async () => {
    const initial = await call<{ scenario: { charge: string } }>('GET', '/__admin/state');
    expect(initial.body.scenario.charge).toBe('success');

    const updated = await call<{ scenario: { charge: string; transfer: string } }>(
      'POST',
      '/__admin/scenario',
      { charge: 'declined', transfer: 'pending', pendingMinutes: 5 },
    );
    expect(updated.body.scenario.charge).toBe('declined');
    expect(updated.body.scenario.transfer).toBe('pending');

    const after = await call<{ scenario: { transfer: string; pendingMinutes: number } }>(
      'GET',
      '/__admin/state',
    );
    expect(after.body.scenario.transfer).toBe('pending');
    expect(after.body.scenario.pendingMinutes).toBe(5);
  });

  it('validates the webhook target payload', async () => {
    const { status } = await call('POST', '/__admin/webhook-target', { url: 'http://x' });
    expect(status).toBe(400);
  });
});

describe('payment provider endpoints', () => {
  it('lists banks and filters direct-debit eligible ones', async () => {
    const all = await call<{ data: unknown[] }>('GET', '/bank');
    expect(all.body.data).toHaveLength(3);

    const eligible = await call<{ data: Array<{ available_for_direct_debit: boolean }> }>(
      'GET',
      '/bank?available_for_direct_debit=true',
    );
    expect(eligible.body.data).toHaveLength(2);
    expect(eligible.body.data.every((bank) => bank.available_for_direct_debit)).toBe(true);
  });

  it('resolves an account name and requires both fields', async () => {
    const resolved = await call<{ data: { account_name: string } }>(
      'GET',
      '/bank/resolve?bank_code=058&account_number=0123456789',
    );
    expect(resolved.body.data.account_name).toBe('SALARIED SOLA');

    const invalid = await call('GET', '/bank/resolve?bank_code=058');
    expect(invalid.status).toBe(400);
  });

  it('walks the mandate lifecycle', async () => {
    const initialized = await call<{ data: { reference: string } }>(
      'POST',
      '/customer/authorization/initialize',
      { email: 'user@example.test', bank_code: '058', account_number: '0123456789' },
    );
    const reference = initialized.body.data.reference;

    const pending = await call<{ data: { status: string } }>(
      'GET',
      `/customer/authorization/verify/${reference}`,
    );
    expect(pending.body.data.status).toBe('pending');

    await call('POST', '/__admin/mandate/events', { event: 'active', reference });
    const active = await call<{ data: { status: string } }>(
      'GET',
      `/customer/authorization/verify/${reference}`,
    );
    expect(active.body.data.status).toBe('active');

    await call('POST', '/customer/authorization/deactivate', {
      authorization_code: 'AUTH_x',
    });
    const deactivated = await call<{ data: { status: string } }>(
      'GET',
      `/customer/authorization/verify/${reference}`,
    );
    expect(deactivated.body.data.status).toBe('failed');

    expect((await call('GET', '/customer/authorization/verify/missing')).status).toBe(404);
  });

  it.each([
    ['success', 200, true],
    ['insufficient_funds', 200, false],
    ['declined', 200, false],
    ['timeout', 504, false],
  ])('handles the %s charge outcome', async (scenario, expectedStatus, expectedSuccess) => {
    await call('POST', '/__admin/scenario', { charge: scenario });
    const { status, body } = await call<{ status: boolean }>(
      'POST',
      '/transaction/charge_authorization',
      {
        authorization_code: 'AUTH_x',
        email: 'user@example.test',
        amount: 100_000,
        reference: 'chg_1',
      },
    );
    expect(status).toBe(expectedStatus);
    if (scenario !== 'timeout') {
      expect(body.status).toBe(expectedSuccess);
    }
  });

  it('verifies a charge', async () => {
    await call('POST', '/transaction/charge_authorization', {
      amount: 100_000,
      reference: 'chg_1',
    });
    const verified = await call<{ data: { status: string } }>('GET', '/transaction/verify/chg_1');
    expect(verified.body.data.status).toBe('success');
    expect((await call('GET', '/transaction/verify/missing')).status).toBe(404);
  });

  it('creates recipients and executes transfers per scenario', async () => {
    const recipient = await call<{ data: { recipient_code: string } }>(
      'POST',
      '/transferrecipient',
      { name: 'Mother', account_number: '0123456789', bank_code: '058' },
    );
    const recipientCode = recipient.body.data.recipient_code;

    const success = await call<{ data: { status: string } }>('POST', '/transfer', {
      recipient: recipientCode,
      amount: 100_000,
      reference: 'trf_1',
      reason: 'Family support',
    });
    expect(success.body.data.status).toBe('success');

    await call('POST', '/__admin/scenario', { transfer: 'pending' });
    const pending = await call<{ data: { status: string } }>('POST', '/transfer', {
      recipient: recipientCode,
      amount: 100_000,
      reference: 'trf_2',
    });
    expect(pending.body.data.status).toBe('pending');

    await call('POST', '/__admin/scenario', { transfer: 'failed' });
    const failed = await call<{ data: { status: string } }>('POST', '/transfer', {
      recipient: recipientCode,
      amount: 100_000,
      reference: 'trf_3',
    });
    expect(failed.body.data.status).toBe('failed');

    const verified = await call<{ data: { status: string } }>('GET', '/transfer/verify/trf_1');
    expect(verified.body.data.status).toBe('success');

    expect((await call('GET', '/transfer/verify/missing')).status).toBe(404);
    expect((await call('POST', '/transfer', { recipient: 'unknown', amount: 1 })).status).toBe(400);
  });
});

describe('KYC endpoints', () => {
  it('verifies BVN and NIN', async () => {
    const bvn = await call<{ verified: boolean; legal_name: string | null }>('POST', '/kyc/bvn', {
      bvn: '12345678901',
    });
    expect(bvn.body).toMatchObject({ verified: true, legal_name: 'SALARIED SOLA' });

    const badBvn = await call<{ verified: boolean }>('POST', '/kyc/bvn', { bvn: '00000000000' });
    expect(badBvn.body.verified).toBe(false);

    const nin = await call<{ verified: boolean }>('POST', '/kyc/nin', { nin: '12345678901' });
    expect(nin.body.verified).toBe(true);
  });

  it('matches names', async () => {
    const match = await call<{ matched: boolean; score: number }>('POST', '/kyc/match-name', {
      first_name: 'Salaried',
      last_name: 'Sola',
      bvn: '12345678901',
    });
    expect(match.body).toMatchObject({ matched: true, score: 1 });

    const mismatch = await call<{ matched: boolean }>('POST', '/kyc/match-name', {
      first_name: 'Someone',
      last_name: 'Else',
      bvn: '12345678901',
    });
    expect(mismatch.body.matched).toBe(false);
  });

  it('simulates KYC failures and name mismatches', async () => {
    await call('POST', '/__admin/scenario', { kyc: { bvnVerified: false } });
    const bvn = await call<{ verified: boolean }>('POST', '/kyc/bvn', { bvn: '12345678901' });
    expect(bvn.body.verified).toBe(false);

    await call('POST', '/__admin/scenario', { kyc: { ninName: 'JOHN DOE' } });
    const nin = await call<{ legal_name: string }>('POST', '/kyc/nin', { nin: '12345678901' });
    expect(nin.body.legal_name).toBe('JOHN DOE');
  });
});

describe('notification endpoints', () => {
  it('records SMS and email deliveries and can fail them', async () => {
    const email = await call<{ data: { status: string } }>('POST', '/email/send', {
      to: 'user@example.test',
      subject: 'Hi',
      text: 'Hello',
    });
    expect(email.body.data.status).toBe('sent');
    const sms = await call<{ data: { status: string } }>('POST', '/sms/send', {
      to: '+2348012345678',
      message: 'Hi',
    });
    expect(sms.body.data.status).toBe('sent');

    const messages = await call<{ data: Array<{ channel: string }> }>('GET', '/__admin/messages');
    expect(messages.body.data.map((message) => message.channel)).toEqual(['email', 'sms']);

    await call('POST', '/__admin/scenario', { email: 'failed' });
    expect(
      (await call('POST', '/email/send', { to: 'user@example.test', subject: 'Hi' })).status,
    ).toBe(502);
    expect((await call('POST', '/sms/send', { to: 'only-to' })).status).toBe(400);
  });
});

describe('webhook delivery', () => {
  it('signs Paystack webhooks verifiably', async () => {
    await call('POST', '/customer/authorization/initialize', { email: 'user@example.test' });
    await call('POST', '/__admin/mandate/events', { event: 'created' });

    expect(receiver.received).toHaveLength(1);
    const delivery = receiver.received[0]!;
    const payload = JSON.parse(delivery.body) as { event: string };

    expect(payload.event).toBe('direct_debit.authorization.created');
    expect(
      verifyPaystackWebhook({
        rawBody: delivery.body,
        secret: 'ps_secret',
        legacySecret: 'ps_secret',
        signature: String(delivery.headers['paystack-signature']),
        legacySignature: String(delivery.headers['x-paystack-signature']),
      }),
    ).toBe(true);
    expect(
      verifyPaystackWebhook({
        rawBody: `${delivery.body} `,
        secret: 'ps_secret',
        legacySecret: 'ps_secret',
        legacySignature: String(delivery.headers['x-paystack-signature']),
      }),
    ).toBe(false);
  });

  it('delivers duplicate webhooks twice with identical payloads', async () => {
    const recipient = await call<{ data: { recipient_code: string } }>(
      'POST',
      '/transferrecipient',
      { name: 'Mother', account_number: '0123456789', bank_code: '058' },
    );
    await call('POST', '/transfer', {
      recipient: recipient.body.data.recipient_code,
      amount: 100_000,
      reference: 'trf_dup',
    });

    await call('POST', '/__admin/transfer/events', { reference: 'trf_dup', event: 'duplicate' });
    expect(receiver.received).toHaveLength(2);
    expect(receiver.received[0]!.body).toBe(receiver.received[1]!.body);
  });

  it('can deliver out-of-order webhooks', async () => {
    const recipient = await call<{ data: { recipient_code: string } }>(
      'POST',
      '/transferrecipient',
      { name: 'Mother', account_number: '0123456789', bank_code: '058' },
    );
    await call('POST', '/transfer', {
      recipient: recipient.body.data.recipient_code,
      amount: 100_000,
      reference: 'trf_ooo',
    });

    await call('POST', '/__admin/transfer/events', {
      reference: 'trf_ooo',
      event: 'out_of_order',
    });
    const events = receiver.received.map(
      (item) => (JSON.parse(item.body) as { event: string }).event,
    );
    expect(events).toEqual(['transfer.success', 'transfer.failed']);
  });

  it('sends a reversal event', async () => {
    const recipient = await call<{ data: { recipient_code: string } }>(
      'POST',
      '/transferrecipient',
      { name: 'Mother', account_number: '0123456789', bank_code: '058' },
    );
    await call('POST', '/transfer', {
      recipient: recipient.body.data.recipient_code,
      amount: 100_000,
      reference: 'trf_rev',
    });
    await call('POST', '/__admin/transfer/events', { reference: 'trf_rev', event: 'reversed' });
    expect((JSON.parse(receiver.received[0]!.body) as { event: string }).event).toBe(
      'transfer.reversed',
    );
  });

  it('returns 409 when no webhook target is configured', async () => {
    await call('POST', '/__admin/reset');
    await call('POST', '/customer/authorization/initialize', { email: 'user@example.test' });
    const { status } = await call('POST', '/__admin/mandate/events', { event: 'created' });
    expect(status).toBe(409);
  });
});

describe('bank feed scenarios', () => {
  it('injects a normal salary credit and notifies Mono', async () => {
    await call('POST', '/__admin/bank-feed/credits', { amount_kobo: 60_000_000 });

    expect(receiver.received).toHaveLength(1);
    const delivery = receiver.received[0]!;
    expect(
      verifyMonoWebhook({
        header: String(delivery.headers['mono-webhook-secret']),
        secret: 'mono_secret',
      }),
    ).toBe(true);

    const transactions = await call<{ data: Array<{ amountKobo: number; type: string }> }>(
      'GET',
      '/bank-data/transactions',
    );
    expect(transactions.body.data).toHaveLength(1);
    expect(transactions.body.data[0]).toMatchObject({ amountKobo: 60_000_000, type: 'credit' });

    const balance = await call<{ data: { balance_kobo: number } }>('GET', '/bank-data/balance');
    expect(balance.body.data.balance_kobo).toBe(60_000_000);
  });

  it('injects a duplicate credit with the same transaction id', async () => {
    const result = await call<{ transactions: string[] }>('POST', '/__admin/bank-feed/credits', {
      amount_kobo: 60_000_000,
      kind: 'duplicate',
    });
    expect(result.body.transactions[0]).toBe(result.body.transactions[1]);
    expect(receiver.received).toHaveLength(2);
  });

  it('injects a partial salary', async () => {
    await call('POST', '/__admin/bank-feed/credits', { amount_kobo: 60_000_000, kind: 'partial' });
    const transactions = await call<{ data: Array<{ amountKobo: number }> }>(
      'GET',
      '/bank-data/transactions',
    );
    expect(transactions.body.data[0]!.amountKobo).toBe(24_000_000);
  });

  it('injects a reversed credit that nets the balance to zero', async () => {
    await call('POST', '/__admin/bank-feed/credits', { amount_kobo: 60_000_000, kind: 'reversed' });
    const transactions = await call<{ data: Array<{ type: string }> }>(
      'GET',
      '/bank-data/transactions',
    );
    expect(transactions.body.data.map((tx) => tx.type)).toEqual(['credit', 'debit']);
    const balance = await call<{ data: { balance_kobo: number } }>('GET', '/bank-data/balance');
    expect(balance.body.data.balance_kobo).toBe(0);
  });

  it('injects a late salary that a since filter can exclude', async () => {
    await call('POST', '/__admin/bank-feed/credits', { amount_kobo: 60_000_000, kind: 'late' });
    const since = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const recent = await call<{ data: unknown[] }>(
      'GET',
      `/bank-data/transactions?since=${encodeURIComponent(since)}`,
    );
    expect(recent.body.data).toHaveLength(0);
  });

  it('validates credit injections', async () => {
    expect((await call('POST', '/__admin/bank-feed/credits', { amount_kobo: -1 })).status).toBe(
      400,
    );
    expect((await call('POST', '/__admin/bank-feed/credits', { kind: 'bogus' })).status).toBe(400);
  });

  it('links and unlinks a bank data account', async () => {
    const link = await call<{ data: { link_url: string; reference: string } }>(
      'POST',
      '/bank-data/link',
      { user_id: 'user-1' },
    );
    expect(link.body.data.link_url).toContain('connect.fake.test');
    expect((await call('POST', '/bank-data/unlink', { account_ref: 'acc_demo' })).status).toBe(200);
  });
});

describe('admin event validation', () => {
  it('returns 404 for unknown mandate or transfer references', async () => {
    expect((await call('POST', '/__admin/mandate/events', { reference: 'missing' })).status).toBe(
      404,
    );
    expect((await call('POST', '/__admin/transfer/events', { reference: 'missing' })).status).toBe(
      404,
    );
  });
});

describe('v2 provider endpoints', () => {
  it('records salary pay-ins', async () => {
    const payin = await call<{ data: { reference: string; status: string } }>('POST', '/payin', {
      user_id: 'user-1',
      amount: 60_000_000,
      reference: 'pyin_1',
      narration: 'SALARY',
    });
    expect(payin.body.data).toMatchObject({ reference: 'pyin_1', status: 'success' });

    const listed = await call<{ data: Array<{ reference: string; amountKobo: number }> }>(
      'GET',
      '/__admin/payins',
    );
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0]).toMatchObject({ reference: 'pyin_1', amountKobo: 60_000_000 });
  });

  it('serves KYC status by reference', async () => {
    const bvn = await call<{ reference: string; verified: boolean }>('POST', '/kyc/bvn', {
      bvn: '12345678901',
    });
    expect(bvn.body.verified).toBe(true);

    const status = await call<{ data: { status: string; legal_name: string } }>(
      'GET',
      `/kyc/status/${bvn.body.reference}`,
    );
    expect(status.body.data).toMatchObject({ status: 'approved', legal_name: 'SALARIED SOLA' });

    expect((await call('GET', '/kyc/status/missing')).status).toBe(404);
  });
});
