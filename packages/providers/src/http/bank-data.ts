import type { BankDataProvider } from '../interfaces';
import type { BankTransaction } from '../types';

type FetchLike = typeof fetch;

export type HttpBankDataProviderOptions = {
  baseUrl: string;
  fetchImpl?: FetchLike;
};

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return typeof value === 'object' && value !== null ? (value as JsonRecord) : {};
}

/**
 * `BankDataProvider` over HTTP. Pointed at `apps/fake-provider` in fake mode;
 * the Mono Connect adapter implements the same interface in `real` mode.
 */
export class HttpBankDataProvider implements BankDataProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: HttpBankDataProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async link(input: { userId: string }): Promise<{ linkUrl: string; reference: string }> {
    const body = await this.post('/bank-data/link', { user_id: input.userId });
    const data = asRecord(body.data);
    return { linkUrl: String(data.link_url), reference: String(data.reference) };
  }

  async listTransactions(input: { accountRef: string; since: string }): Promise<BankTransaction[]> {
    const query = new URLSearchParams({ account_ref: input.accountRef, since: input.since });
    const body = await this.get(`/bank-data/transactions?${query.toString()}`);
    const rows = Array.isArray(body.data) ? body.data : [];
    return rows.map((row) => {
      const data = asRecord(row);
      return {
        id: String(data.id),
        amountKobo: Number(data.amountKobo ?? data.amount_kobo ?? 0),
        type: data.type === 'debit' ? 'debit' : 'credit',
        narration: String(data.narration ?? ''),
        postedAt: String(data.postedAt ?? data.posted_at ?? ''),
      };
    });
  }

  async getBalance(accountRef: string): Promise<number> {
    const query = new URLSearchParams({ account_ref: accountRef });
    const body = await this.get(`/bank-data/balance?${query.toString()}`);
    return Number(asRecord(body.data).balance_kobo ?? 0);
  }

  async unlink(accountRef: string): Promise<void> {
    await this.post('/bank-data/unlink', { account_ref: accountRef });
  }

  private async get(path: string): Promise<JsonRecord> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`);
    if (!response.ok) {
      throw new Error(`Bank data provider request failed with status ${response.status}`);
    }
    return (await response.json()) as JsonRecord;
  }

  private async post(path: string, payload: JsonRecord): Promise<JsonRecord> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`Bank data provider request failed with status ${response.status}`);
    }
    return (await response.json()) as JsonRecord;
  }
}
