import type { PaymentProvider } from '../interfaces';
import { normalizeTransferStatus, ProviderError } from '../ports';
import type {
  PayInInput,
  PayInResult,
  PaymentWebhookEvent,
  RawProviderEvent,
  VirtualAccount,
  VirtualAccountProvider,
} from '../ports';
import type {
  Address,
  Bank,
  ChargeResult,
  MandateState,
  MandateStatus,
  TransferResult,
  TransferStatus,
} from '../types';
import { verifyPaystackWebhook } from '../webhooks';

type FetchLike = typeof fetch;
type JsonRecord = Record<string, unknown>;

export type HttpPaymentProviderOptions = {
  baseUrl: string;
  fetchImpl?: FetchLike;
  /** Secret used to verify provider webhooks. */
  webhookSecret?: string;
};

const MANDATE_STATUS: Record<string, MandateStatus> = {
  pending: 'pending_authorization',
  authorized: 'authorized',
  active: 'active',
  failed: 'failed',
  revoked: 'revoked',
};

function asRecord(value: unknown): JsonRecord {
  return typeof value === 'object' && value !== null ? (value as JsonRecord) : {};
}

function mapChargeStatus(raw: unknown): ChargeResult['status'] {
  if (raw === 'success') return 'success';
  if (raw === 'failed') return 'failed';
  return 'pending';
}

function mapTransferStatus(raw: unknown): TransferStatus {
  if (raw === 'success') return 'success';
  if (raw === 'failed') return 'failed';
  if (raw === 'reversed') return 'reversed';
  return 'pending';
}

/**
 * `PaymentProvider` over an HTTP API shaped like Paystack's.
 * Pointed at `apps/fake-provider` in fake mode; the real adapter reuses the
 * same mapping against Paystack with live credentials.
 */
export class HttpPaymentProvider implements PaymentProvider, VirtualAccountProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly webhookSecret?: string;

  constructor(options: HttpPaymentProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.webhookSecret = options.webhookSecret;
  }

  async listDirectDebitBanks(): Promise<Bank[]> {
    const body = await this.get('/bank?available_for_direct_debit=true');
    const banks = Array.isArray(body.data) ? body.data : [];
    return banks.map((bank) => {
      const record = asRecord(bank);
      return {
        code: String(record.code),
        name: String(record.name),
        availableForDirectDebit: record.available_for_direct_debit === true,
      };
    });
  }

  async resolveAccount(bankCode: string, accountNumber: string): Promise<{ accountName: string }> {
    const body = await this.get(
      `/bank/resolve?bank_code=${encodeURIComponent(bankCode)}&account_number=${encodeURIComponent(accountNumber)}`,
    );
    return { accountName: String(asRecord(body.data).account_name) };
  }

  async initMandate(input: {
    userEmail: string;
    bankCode: string;
    accountNumber: string;
    address: Address;
  }): Promise<{ reference: string; authorizationStep: { type: 'redirect'; url: string } }> {
    const body = await this.post('/customer/authorization/initialize', {
      email: input.userEmail,
      bank_code: input.bankCode,
      account_number: input.accountNumber,
      address: input.address,
    });
    const data = asRecord(body.data);
    return {
      reference: String(data.reference),
      authorizationStep: { type: 'redirect', url: String(data.authorization_url) },
    };
  }

  async verifyMandate(reference: string): Promise<MandateState> {
    const body = await this.get(`/customer/authorization/verify/${encodeURIComponent(reference)}`);
    const raw = String(asRecord(body.data).status);
    return { reference, status: MANDATE_STATUS[raw] ?? 'pending_authorization' };
  }

  async deactivateMandate(authorizationCode: string): Promise<void> {
    await this.post('/customer/authorization/deactivate', {
      authorization_code: authorizationCode,
    });
  }

  async chargeMandate(input: {
    authorizationCode: string;
    email: string;
    amountKobo: number;
    reference: string;
  }): Promise<ChargeResult> {
    const body = await this.post('/transaction/charge_authorization', {
      authorization_code: input.authorizationCode,
      email: input.email,
      amount: input.amountKobo,
      reference: input.reference,
    });
    const data = asRecord(body.data);
    const status = body.status === true ? 'success' : mapChargeStatus(data.status);
    const result: ChargeResult = {
      reference: input.reference,
      status,
      providerRef: String(data.id ?? ''),
    };
    if (status === 'failed') {
      result.failureReason = String(body.message ?? 'charge failed');
    }
    return result;
  }

  async verifyCharge(reference: string): Promise<ChargeResult> {
    const body = await this.get(`/transaction/verify/${encodeURIComponent(reference)}`);
    const data = asRecord(body.data);
    return {
      reference,
      status: mapChargeStatus(data.status),
      providerRef: String(data.id ?? ''),
      ...(data.failure_reason ? { failureReason: String(data.failure_reason) } : {}),
    };
  }

  async createRecipient(input: {
    bankCode: string;
    accountNumber: string;
    name: string;
  }): Promise<{ recipientCode: string }> {
    const body = await this.post('/transferrecipient', {
      type: 'nuban',
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
    });
    return { recipientCode: String(asRecord(body.data).recipient_code) };
  }

  async transfer(input: {
    recipientCode: string;
    amountKobo: number;
    reference: string;
    reason: string;
  }): Promise<TransferResult> {
    const body = await this.post('/transfer', {
      source: 'balance',
      recipient: input.recipientCode,
      amount: input.amountKobo,
      reference: input.reference,
      reason: input.reason,
    });
    const data = asRecord(body.data);
    return {
      reference: input.reference,
      status: mapTransferStatus(data.status),
      providerRef: String(data.transfer_code ?? ''),
    };
  }

  async verifyTransfer(reference: string): Promise<TransferResult> {
    const body = await this.get(`/transfer/verify/${encodeURIComponent(reference)}`);
    const data = asRecord(body.data);
    return {
      reference,
      status: mapTransferStatus(data.status),
      providerRef: String(data.transfer_code ?? ''),
    };
  }

  async payIn(input: PayInInput): Promise<PayInResult> {
    const body = await this.post('/payin', {
      user_id: input.userId,
      amount: input.amountKobo,
      reference: input.reference,
      narration: input.narration,
    });
    const data = asRecord(body.data);
    return {
      reference: String(data.reference ?? input.reference),
      status: normalizeTransferStatus(String(data.status ?? 'pending')),
      providerRef: String(data.id ?? ''),
      amountKobo: Number(data.amount ?? input.amountKobo),
    };
  }

  async createVirtualAccount(input: { userId: string; name?: string }): Promise<VirtualAccount> {
    const body = await this.post('/virtual-account', {
      user_id: input.userId,
      name: input.name,
    });
    const data = asRecord(body.data);
    return {
      accountName: String(data.account_name ?? ''),
      accountNumber: String(data.account_number ?? ''),
      bankName: String(data.bank_name ?? ''),
      providerRef: String(data.provider_ref ?? ''),
    };
  }

  async handleWebhook(event: RawProviderEvent): Promise<PaymentWebhookEvent> {
    if (!this.webhookSecret) {
      throw new ProviderError('webhook secret is not configured');
    }
    const valid = verifyPaystackWebhook({
      rawBody: event.rawBody,
      secret: this.webhookSecret,
      legacySecret: this.webhookSecret,
      signature: event.headers['paystack-signature'],
      legacySignature: event.headers['x-paystack-signature'],
    });
    if (!valid) {
      throw new ProviderError('invalid webhook signature');
    }

    let payload: { event?: string; data?: { reference?: string; status?: string } };
    try {
      payload = JSON.parse(event.rawBody.toString()) as typeof payload;
    } catch {
      throw new ProviderError('invalid webhook payload');
    }
    const reference = payload.data?.reference;
    if (!reference) {
      throw new ProviderError('webhook has no reference');
    }

    const eventWord = payload.event?.split('.')[1] ?? payload.data?.status ?? 'pending';
    const isPayIn =
      payload.event?.startsWith('charge') ?? payload.event?.startsWith('payin') ?? false;
    return {
      reference,
      status: normalizeTransferStatus(eventWord),
      kind: isPayIn ? 'payin' : 'transfer',
    };
  }

  private async get(path: string): Promise<JsonRecord> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`);
    if (!response.ok) {
      throw new Error(`Payment provider request failed with status ${response.status}`);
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
      throw new Error(`Payment provider request failed with status ${response.status}`);
    }
    return (await response.json()) as JsonRecord;
  }
}
