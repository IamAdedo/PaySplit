import { randomUUID } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

import { state } from '../state';

const BANKS = [
  { code: '058', name: 'GTBank', available_for_direct_debit: true },
  { code: '044', name: 'Access Bank', available_for_direct_debit: true },
  { code: '999', name: 'Unsupported Bank', available_for_direct_debit: false },
];

function paystackError(message: string): { status: false; message: string } {
  return { status: false, message };
}

export async function paymentRoutes(app: FastifyInstance): Promise<void> {
  app.get('/bank', async (request) => {
    const query = request.query as { available_for_direct_debit?: string };
    const banks =
      query.available_for_direct_debit === 'true'
        ? BANKS.filter((bank) => bank.available_for_direct_debit)
        : BANKS;
    return { status: true, data: banks };
  });

  app.get('/bank/resolve', async (request, reply) => {
    const query = request.query as { bank_code?: string; account_number?: string };
    if (!query.bank_code || !query.account_number) {
      return reply.code(400).send(paystackError('bank_code and account_number are required'));
    }
    return {
      status: true,
      data: {
        account_name: 'SALARIED SOLA',
        account_number: query.account_number,
        bank_code: query.bank_code,
      },
    };
  });

  app.post('/customer/authorization/initialize', async (request) => {
    const body = request.body as { email?: string; bank_code?: string; account_number?: string };
    const reference = `mdt_${randomUUID()}`;
    state.mandates.set(reference, {
      reference,
      email: body.email ?? '',
      bankCode: body.bank_code ?? '',
      accountNumber: body.account_number ?? '',
      status: state.scenario.mandate.status,
    });
    return {
      status: true,
      data: {
        reference,
        authorization_url: `https://checkout.fake.test/mandate/${reference}`,
        access_code: `ac_${randomUUID()}`,
      },
    };
  });

  app.get('/customer/authorization/verify/:reference', async (request, reply) => {
    const { reference } = request.params as { reference: string };
    const mandate = state.mandates.get(reference);
    if (!mandate) {
      return reply.code(404).send(paystackError('mandate not found'));
    }
    const status = mandate.status === 'created' ? 'pending' : mandate.status;
    return { status: true, data: { reference, status } };
  });

  app.post('/customer/authorization/deactivate', async (request, reply) => {
    const body = request.body as { authorization_code?: string };
    if (!body.authorization_code) {
      return reply.code(400).send(paystackError('authorization_code is required'));
    }
    for (const mandate of state.mandates.values()) {
      mandate.status = 'failed';
    }
    return { status: true, message: 'Authorization deactivated' };
  });

  app.post('/transaction/charge_authorization', async (request, reply) => {
    const body = request.body as {
      authorization_code?: string;
      email?: string;
      amount?: number;
      reference?: string;
    };
    const reference = body.reference ?? `chg_${randomUUID()}`;
    const amountKobo = body.amount ?? 0;
    const scenario = state.scenario.charge;

    if (scenario === 'timeout') {
      return reply.code(504).send(paystackError('Gateway timeout'));
    }
    if (scenario === 'insufficient_funds' || scenario === 'declined') {
      const failureReason = scenario === 'insufficient_funds' ? 'insufficient_funds' : 'declined';
      state.charges.set(reference, { reference, amountKobo, status: 'failed', failureReason });
      return {
        status: false,
        message: scenario === 'insufficient_funds' ? 'Insufficient funds' : 'Declined',
        data: { reference, status: 'failed' },
      };
    }

    state.charges.set(reference, { reference, amountKobo, status: 'success' });
    return {
      status: true,
      message: 'Charge attempted',
      data: { reference, status: 'success', amount: amountKobo, id: `chg_${randomUUID()}` },
    };
  });

  app.get('/transaction/verify/:reference', async (request, reply) => {
    const { reference } = request.params as { reference: string };
    const charge = state.charges.get(reference);
    if (!charge) {
      return reply.code(404).send(paystackError('charge not found'));
    }
    return {
      status: true,
      data: {
        reference,
        status: charge.status,
        amount: charge.amountKobo,
        failure_reason: charge.failureReason,
      },
    };
  });

  app.post('/transferrecipient', async (request, reply) => {
    const body = request.body as {
      name?: string;
      account_number?: string;
      bank_code?: string;
    };
    if (!body.name || !body.account_number || !body.bank_code) {
      return reply.code(400).send(paystackError('name, account_number and bank_code are required'));
    }
    const recipientCode = `rcp_${randomUUID()}`;
    state.recipients.set(recipientCode, {
      bankCode: body.bank_code,
      accountNumber: body.account_number,
      name: body.name,
    });
    return {
      status: true,
      data: {
        recipient_code: recipientCode,
        details: {
          authorization_code: null,
          account_number: body.account_number,
          bank_code: body.bank_code,
        },
      },
    };
  });

  app.post('/transfer', async (request, reply) => {
    const body = request.body as {
      recipient?: string;
      amount?: number;
      reference?: string;
      reason?: string;
    };
    if (!body.recipient || !state.recipients.has(body.recipient)) {
      return reply.code(400).send(paystackError('unknown recipient'));
    }
    const reference = body.reference ?? `trf_${randomUUID()}`;
    const scenario = state.scenario.transfer;
    const status =
      scenario === 'pending' ? 'pending' : scenario === 'failed' ? 'failed' : 'success';
    state.transfers.set(reference, {
      reference,
      recipientCode: body.recipient,
      amountKobo: body.amount ?? 0,
      reason: body.reason ?? '',
      status,
      createdAt: new Date().toISOString(),
    });
    return {
      status: true,
      data: {
        transfer_code: `trf_${randomUUID()}`,
        reference,
        status,
        amount: body.amount ?? 0,
      },
    };
  });

  app.get('/transfer/verify/:reference', async (request, reply) => {
    const { reference } = request.params as { reference: string };
    const transfer = state.transfers.get(reference);
    if (!transfer) {
      return reply.code(404).send(paystackError('transfer not found'));
    }
    return {
      status: true,
      data: {
        reference,
        status: transfer.status,
        amount: transfer.amountKobo,
        reason: transfer.reason,
      },
    };
  });

  app.post('/payin', async (request) => {
    const body = request.body as {
      user_id?: string;
      amount?: number;
      reference?: string;
      narration?: string;
    };
    const reference = body.reference ?? `pyin_${randomUUID()}`;
    state.salaryPayins.push({
      reference,
      userId: body.user_id ?? '',
      amountKobo: body.amount ?? 0,
      narration: body.narration ?? '',
      status: 'success',
      createdAt: new Date().toISOString(),
    });
    return {
      status: true,
      data: {
        reference,
        id: `pyin_${randomUUID()}`,
        amount: body.amount ?? 0,
        status: 'success',
      },
    };
  });

  app.post('/virtual-account', async (request) => {
    const body = request.body as { user_id?: string; name?: string };
    const userId = body.user_id ?? 'anonymous';
    const existing = state.virtualAccounts.get(userId);
    if (existing) {
      return { status: true, data: existing };
    }
    const account = {
      account_name: body.name ?? 'PAYSPLIT USER',
      account_number: `99${String(Math.floor(Math.random() * 100_000_000)).padStart(8, '0')}`,
      bank_name: 'Wema Bank',
      provider_ref: `va_${randomUUID()}`,
    };
    state.virtualAccounts.set(userId, account);
    return { status: true, data: account };
  });
}
