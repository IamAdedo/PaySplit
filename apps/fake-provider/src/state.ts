import type { BankTransaction } from '@paysplit/providers';

export type ChargeScenario = 'success' | 'insufficient_funds' | 'declined' | 'timeout';
export type TransferScenario = 'success' | 'pending' | 'failed' | 'reversed';
export type MandateScenario = 'created' | 'authorized' | 'active' | 'failed';
export type DeliveryScenario = 'sent' | 'failed';

export type Scenario = {
  mandate: { status: MandateScenario; delayMs: number };
  charge: ChargeScenario;
  transfer: TransferScenario;
  pendingMinutes: number;
  sms: DeliveryScenario;
  email: DeliveryScenario;
  kyc: {
    bvnVerified: boolean;
    ninVerified: boolean;
    bvnName: string | null;
    ninName: string | null;
    livenessVerified: boolean;
  };
};

export type MandateRecord = {
  reference: string;
  email: string;
  bankCode: string;
  accountNumber: string;
  status: MandateScenario;
};

export type ChargeRecord = {
  reference: string;
  amountKobo: number;
  status: 'pending' | 'success' | 'failed';
  failureReason?: string;
};

export type TransferRecord = {
  reference: string;
  recipientCode: string;
  amountKobo: number;
  reason: string;
  status: 'pending' | 'success' | 'failed' | 'reversed';
  createdAt: string;
};

export type WebhookEntry = {
  event: string;
  payload: unknown;
  signature: string | null;
  target: string;
  deliveredAt: string;
  responseStatus: number | null;
};

export type BankFeedEntry = BankTransaction & { accountRef: string };

export type DeliveredMessage = {
  channel: 'sms' | 'email';
  to: string;
  subject?: string;
  body: string;
  sentAt: string;
};

export type SalaryPayinRecord = {
  reference: string;
  userId: string;
  amountKobo: number;
  narration: string;
  status: 'pending' | 'success' | 'failed';
  createdAt: string;
};

export type VirtualAccountRecord = {
  account_name: string;
  account_number: string;
  bank_name: string;
  provider_ref: string;
};

export type KycResultRecord = { verified: boolean; legalName: string | null };

export type WebhookTarget = {
  url: string;
  paystackSecret: string;
  monoSecret: string;
};

export type FakeProviderState = {
  scenario: Scenario;
  webhookTarget: WebhookTarget | null;
  mandates: Map<string, MandateRecord>;
  charges: Map<string, ChargeRecord>;
  transfers: Map<string, TransferRecord>;
  recipients: Map<string, { bankCode: string; accountNumber: string; name: string }>;
  webhooks: WebhookEntry[];
  bankFeed: BankFeedEntry[];
  bankFeedBalanceKobo: number;
  messages: DeliveredMessage[];
  salaryPayins: SalaryPayinRecord[];
  kycResults: Map<string, KycResultRecord>;
  virtualAccounts: Map<string, VirtualAccountRecord>;
};

function createState(): FakeProviderState {
  return {
    scenario: {
      mandate: { status: 'created', delayMs: 0 },
      charge: 'success',
      transfer: 'success',
      pendingMinutes: 0,
      sms: 'sent',
      email: 'sent',
      kyc: {
        bvnVerified: true,
        ninVerified: true,
        bvnName: 'SALARIED SOLA',
        ninName: 'SALARIED SOLA',
        livenessVerified: true,
      },
    },
    webhookTarget: null,
    mandates: new Map(),
    charges: new Map(),
    transfers: new Map(),
    recipients: new Map(),
    webhooks: [],
    bankFeed: [],
    bankFeedBalanceKobo: 0,
    messages: [],
    salaryPayins: [],
    kycResults: new Map(),
    virtualAccounts: new Map(),
  };
}

export const state: FakeProviderState = createState();

/** Clears every record and restores the default scenario. */
export function resetState(): void {
  const fresh = createState();
  state.scenario = fresh.scenario;
  state.webhookTarget = null;
  state.mandates.clear();
  state.charges.clear();
  state.transfers.clear();
  state.recipients.clear();
  state.webhooks.length = 0;
  state.bankFeed.length = 0;
  state.bankFeedBalanceKobo = 0;
  state.messages.length = 0;
  state.salaryPayins.length = 0;
  state.kycResults.clear();
  state.virtualAccounts.clear();
}

/** Merge a partial scenario update. */
export function updateScenario(update: {
  mandate?: Partial<Scenario['mandate']>;
  charge?: ChargeScenario;
  transfer?: TransferScenario;
  pendingMinutes?: number;
  sms?: DeliveryScenario;
  email?: DeliveryScenario;
  kyc?: Partial<Scenario['kyc']>;
}): void {
  if (update.mandate) Object.assign(state.scenario.mandate, update.mandate);
  if (update.charge) state.scenario.charge = update.charge;
  if (update.transfer) state.scenario.transfer = update.transfer;
  if (update.pendingMinutes !== undefined) state.scenario.pendingMinutes = update.pendingMinutes;
  if (update.sms) state.scenario.sms = update.sms;
  if (update.email) state.scenario.email = update.email;
  if (update.kyc) Object.assign(state.scenario.kyc, update.kyc);
}
