import type { BankTransaction } from '@paysplit/providers';

export type ChargeScenario = 'success' | 'insufficient_funds' | 'declined' | 'timeout';
export type TransferScenario = 'success' | 'pending' | 'failed' | 'reversed';
export type MandateScenario = 'created' | 'authorized' | 'active' | 'failed';

export type Scenario = {
  mandate: { status: MandateScenario; delayMs: number };
  charge: ChargeScenario;
  transfer: TransferScenario;
  pendingMinutes: number;
  kyc: {
    bvnVerified: boolean;
    ninVerified: boolean;
    bvnName: string | null;
    ninName: string | null;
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
};

function createState(): FakeProviderState {
  return {
    scenario: {
      mandate: { status: 'created', delayMs: 0 },
      charge: 'success',
      transfer: 'success',
      pendingMinutes: 0,
      kyc: {
        bvnVerified: true,
        ninVerified: true,
        bvnName: 'SALARIED SOLA',
        ninName: 'SALARIED SOLA',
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
}

/** Merge a partial scenario update. */
export function updateScenario(update: {
  mandate?: Partial<Scenario['mandate']>;
  charge?: ChargeScenario;
  transfer?: TransferScenario;
  pendingMinutes?: number;
  kyc?: Partial<Scenario['kyc']>;
}): void {
  if (update.mandate) Object.assign(state.scenario.mandate, update.mandate);
  if (update.charge) state.scenario.charge = update.charge;
  if (update.transfer) state.scenario.transfer = update.transfer;
  if (update.pendingMinutes !== undefined) state.scenario.pendingMinutes = update.pendingMinutes;
  if (update.kyc) Object.assign(state.scenario.kyc, update.kyc);
}
