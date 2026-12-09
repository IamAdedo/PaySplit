import { randomUUID } from 'node:crypto';

import type { FastifyInstance, FastifyReply } from 'fastify';

import { resetState, state, updateScenario } from '../state';
import type { ChargeScenario, TransferScenario } from '../state';
import {
  dispatchMonoWebhook,
  dispatchPaystackWebhook,
  WebhookTargetMissingError,
} from '../webhook-dispatcher';

const BANK_FEED_KINDS = ['normal', 'duplicate', 'partial', 'reversed', 'late'] as const;
type BankFeedKind = (typeof BANK_FEED_KINDS)[number];

function webhookError(reply: FastifyReply, error: unknown): FastifyReply {
  if (error instanceof WebhookTargetMissingError) {
    return reply.code(409).send({ status: false, message: error.message });
  }
  throw error;
}

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.post('/__admin/reset', async () => {
    resetState();
    return { status: true };
  });

  app.get('/__admin/state', async () => ({
    scenario: state.scenario,
    webhookTargetUrl: state.webhookTarget?.url ?? null,
    mandates: state.mandates.size,
    charges: state.charges.size,
    transfers: state.transfers.size,
    webhooks: state.webhooks.length,
    bankFeed: state.bankFeed.length,
  }));

  app.post('/__admin/scenario', async (request) => {
    const body = request.body as {
      mandate?: { status?: 'created' | 'authorized' | 'active' | 'failed'; delayMs?: number };
      charge?: ChargeScenario;
      transfer?: TransferScenario;
      pendingMinutes?: number;
      kyc?: {
        bvnVerified?: boolean;
        ninVerified?: boolean;
        bvnName?: string | null;
        ninName?: string | null;
      };
      sms?: 'sent' | 'failed';
      email?: 'sent' | 'failed';
    };
    updateScenario(body);
    if (body.mandate?.status) {
      for (const mandate of state.mandates.values()) {
        mandate.status = body.mandate.status;
      }
    }
    return { status: true, scenario: state.scenario };
  });

  app.post('/__admin/webhook-target', async (request, reply) => {
    const body = request.body as {
      url?: string;
      paystack_secret?: string;
      mono_secret?: string;
    };
    if (!body.url || !body.paystack_secret || !body.mono_secret) {
      return reply
        .code(400)
        .send({ status: false, message: 'url, paystack_secret and mono_secret are required' });
    }
    state.webhookTarget = {
      url: body.url,
      paystackSecret: body.paystack_secret,
      monoSecret: body.mono_secret,
    };
    return { status: true };
  });

  app.get('/__admin/webhooks', async () => ({ status: true, data: state.webhooks }));

  app.get('/__admin/messages', async () => ({ status: true, data: state.messages }));

  app.get('/__admin/payins', async () => ({ status: true, data: state.salaryPayins }));

  app.post('/__admin/transfer/status', async (request, reply) => {
    const body = request.body as {
      reference?: string;
      status?: 'pending' | 'success' | 'failed' | 'reversed';
    };
    const transfer = body.reference
      ? state.transfers.get(body.reference)
      : [...state.transfers.values()].at(-1);
    if (!transfer) {
      return reply.code(404).send({ status: false, message: 'transfer not found' });
    }
    if (!body.status) {
      return reply.code(400).send({ status: false, message: 'status is required' });
    }
    transfer.status = body.status;
    return { status: true };
  });

  app.post('/__admin/mandate/events', async (request, reply) => {
    const body = request.body as {
      event?: 'created' | 'active' | 'failed';
      reference?: string;
    };
    const reference = body.reference ?? [...state.mandates.keys()].at(-1);
    const mandate = reference ? state.mandates.get(reference) : undefined;
    if (!reference || !mandate) {
      return reply.code(404).send({ status: false, message: 'mandate not found' });
    }

    const event = body.event ?? 'created';
    const eventName =
      event === 'active'
        ? 'direct_debit.authorization.active'
        : event === 'failed'
          ? 'direct_debit.authorization.failed'
          : 'direct_debit.authorization.created';
    if (event !== 'created') {
      mandate.status = event === 'active' ? 'active' : 'failed';
    }

    try {
      const webhook = await dispatchPaystackWebhook(
        eventName,
        { reference, status: mandate.status },
        { delayMs: state.scenario.mandate.delayMs },
      );
      return { status: true, webhook };
    } catch (error) {
      return webhookError(reply, error);
    }
  });

  app.post('/__admin/transfer/events', async (request, reply) => {
    const body = request.body as {
      event?: 'success' | 'failed' | 'reversed' | 'duplicate' | 'out_of_order';
      reference?: string;
    };
    const reference = body.reference ?? [...state.transfers.keys()].at(-1);
    const transfer = reference ? state.transfers.get(reference) : undefined;
    if (!reference || !transfer) {
      return reply.code(404).send({ status: false, message: 'transfer not found' });
    }

    const event = body.event ?? 'success';
    const data = {
      reference,
      transfer_code: `trf_${reference}`,
      amount: transfer.amountKobo,
    };

    try {
      if (event === 'duplicate') {
        await dispatchPaystackWebhook('transfer.success', data);
        await dispatchPaystackWebhook('transfer.success', data);
      } else if (event === 'out_of_order') {
        await dispatchPaystackWebhook('transfer.success', data);
        await dispatchPaystackWebhook('transfer.failed', data);
      } else if (event === 'failed') {
        transfer.status = 'failed';
        await dispatchPaystackWebhook('transfer.failed', data);
      } else if (event === 'reversed') {
        await dispatchPaystackWebhook('transfer.reversed', data);
      } else {
        transfer.status = 'success';
        await dispatchPaystackWebhook('transfer.success', data);
      }
      return { status: true };
    } catch (error) {
      return webhookError(reply, error);
    }
  });

  app.post('/__admin/bank-feed/credits', async (request, reply) => {
    const body = request.body as {
      amount_kobo?: number;
      narration?: string;
      kind?: BankFeedKind;
      account_ref?: string;
    };
    const amountKobo = body.amount_kobo ?? 60_000_000;
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
      return reply
        .code(400)
        .send({ status: false, message: 'amount_kobo must be a positive integer' });
    }
    const kind = body.kind ?? 'normal';
    if (!BANK_FEED_KINDS.includes(kind)) {
      return reply.code(400).send({ status: false, message: `unknown kind ${kind}` });
    }

    const accountRef = body.account_ref ?? 'acc_demo';
    const narration = body.narration ?? 'SALARY PAYMENT';
    const now = new Date().toISOString();
    const created: string[] = [];

    const push = (
      amount: number,
      type: 'credit' | 'debit',
      text: string,
      postedAt = now,
      id = `tx_${randomUUID()}`,
    ): string => {
      state.bankFeed.push({ id, amountKobo: amount, type, narration: text, postedAt, accountRef });
      state.bankFeedBalanceKobo += type === 'credit' ? amount : -amount;
      created.push(id);
      return id;
    };

    try {
      switch (kind) {
        case 'duplicate': {
          const id = push(amountKobo, 'credit', narration);
          await dispatchMonoWebhook('mono.events.account_updated', {
            account: { _id: accountRef },
          });
          await dispatchMonoWebhook('mono.events.account_updated', {
            account: { _id: accountRef },
          });
          return { status: true, kind, transactions: [id, id] };
        }
        case 'partial': {
          push(Math.floor((amountKobo * 2) / 5), 'credit', `${narration} PARTIAL`);
          break;
        }
        case 'reversed': {
          push(amountKobo, 'credit', narration);
          push(amountKobo, 'debit', `REVERSAL: ${narration}`);
          break;
        }
        case 'late': {
          push(
            amountKobo,
            'credit',
            `${narration} LATE`,
            new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
          );
          break;
        }
        default: {
          push(amountKobo, 'credit', narration);
        }
      }
      await dispatchMonoWebhook('mono.events.account_updated', { account: { _id: accountRef } });
      return { status: true, kind, transactions: created };
    } catch (error) {
      return webhookError(reply, error);
    }
  });
}
