import { randomUUID } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

import { state } from '../state';

export async function bankDataRoutes(app: FastifyInstance): Promise<void> {
  app.post('/bank-data/link', async (request) => {
    const body = request.body as { user_id?: string };
    const reference = `lnk_${randomUUID()}`;
    return {
      status: true,
      data: {
        user_id: body.user_id ?? null,
        link_url: `https://connect.fake.test/${reference}`,
        reference,
      },
    };
  });

  app.get('/bank-data/transactions', async (request) => {
    const query = request.query as { account_ref?: string; since?: string };
    const since = query.since ? new Date(query.since).getTime() : 0;
    const transactions = state.bankFeed.filter(
      (transaction) =>
        (!query.account_ref || transaction.accountRef === query.account_ref) &&
        new Date(transaction.postedAt).getTime() >= since,
    );
    return { status: true, data: transactions };
  });

  app.get('/bank-data/balance', async (request) => {
    const query = request.query as { account_ref?: string };
    return {
      status: true,
      data: { account_ref: query.account_ref ?? null, balance_kobo: state.bankFeedBalanceKobo },
    };
  });

  app.post('/bank-data/unlink', async () => ({ status: true }));
}
