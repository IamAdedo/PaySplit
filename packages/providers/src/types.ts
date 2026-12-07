/** Which implementation of each adapter the runtime should use. */
export type ProviderMode = 'fake' | 'real';

export type Bank = {
  code: string;
  name: string;
  availableForDirectDebit: boolean;
};

export type Address = {
  line1: string;
  city: string;
  state: string;
  country: string;
};

export type AuthStep = {
  type: 'redirect';
  url: string;
};

export type MandateStatus =
  'pending_authorization' | 'authorized' | 'active' | 'failed' | 'revoked';

export type MandateState = {
  reference: string;
  status: MandateStatus;
};

export type ChargeStatus = 'pending' | 'success' | 'failed';

export type ChargeResult = {
  reference: string;
  status: ChargeStatus;
  providerRef: string;
  failureReason?: string;
};

export type TransferStatus = 'pending' | 'success' | 'failed' | 'reversed';

export type TransferResult = {
  reference: string;
  status: TransferStatus;
  providerRef: string;
};

export type KycResult = {
  verified: boolean;
  legalName: string | null;
  reference: string;
};

export type NameMatchResult = {
  matched: boolean;
  score: number;
};

export type BankTransaction = {
  id: string;
  amountKobo: number;
  type: 'credit' | 'debit';
  narration: string;
  postedAt: string;
};

export type DeliveryResult = {
  providerRef: string;
  status: 'sent' | 'failed';
};

export type LlmCompletion = {
  text: string;
  model: string;
};
