import type {
  Address,
  AuthStep,
  Bank,
  BankTransaction,
  ChargeResult,
  DeliveryResult,
  KycResult,
  LlmCompletion,
  MandateState,
  NameMatchResult,
  TransferResult,
} from './types';
import type { PayInInput, PayInResult, PaymentWebhookEvent, RawProviderEvent } from './ports';

/** Payment, mandate and payout operations (Paystack in `real` mode). */
export interface PaymentProvider {
  listDirectDebitBanks(): Promise<Bank[]>;
  resolveAccount(bankCode: string, accountNumber: string): Promise<{ accountName: string }>;
  initMandate(input: {
    userEmail: string;
    bankCode: string;
    accountNumber: string;
    address: Address;
  }): Promise<{ reference: string; authorizationStep: AuthStep }>;
  verifyMandate(reference: string): Promise<MandateState>;
  deactivateMandate(authorizationCode: string): Promise<void>;
  chargeMandate(input: {
    authorizationCode: string;
    email: string;
    amountKobo: number;
    reference: string;
  }): Promise<ChargeResult>;
  verifyCharge(reference: string): Promise<ChargeResult>;
  createRecipient(input: {
    bankCode: string;
    accountNumber: string;
    name: string;
  }): Promise<{ recipientCode: string }>;
  transfer(input: {
    recipientCode: string;
    amountKobo: number;
    reference: string;
    reason: string;
  }): Promise<TransferResult>;
  verifyTransfer(reference: string): Promise<TransferResult>;
  /** Credits the user's salary account (salary pay-in through the rail). */
  payIn(input: PayInInput): Promise<PayInResult>;
  /** Verifies a provider callback and returns one normalized event. */
  handleWebhook(event: RawProviderEvent): Promise<PaymentWebhookEvent>;
}

/** Identity verification (Dojah or Smile ID in `real` mode). */
export interface KycProvider {
  verifyBvn(input: { bvn: string }): Promise<KycResult>;
  verifyNin(input: { nin: string }): Promise<KycResult>;
  matchName(input: { firstName: string; lastName: string; bvn: string }): Promise<NameMatchResult>;
}

/** Bank feed access (an open-banking adapter in `real` mode, v2). */
export interface BankDataProvider {
  link(input: { userId: string }): Promise<{ linkUrl: string; reference: string }>;
  listTransactions(input: { accountRef: string; since: string }): Promise<BankTransaction[]>;
  getBalance(accountRef: string): Promise<number>;
  unlink(accountRef: string): Promise<void>;
}

/** Transactional SMS (Termii in `real` mode). */
export interface SmsProvider {
  send(input: { to: string; message: string }): Promise<DeliveryResult>;
}

/** Transactional email (Gmail SMTP via nodemailer in `real` mode). */
export interface EmailProvider {
  send(input: {
    to: string;
    subject: string;
    html: string;
    text?: string;
  }): Promise<DeliveryResult>;
}

/** Narration scoring and other LLM calls (Claude in `real` mode). */
export interface LlmProvider {
  complete(input: { system?: string; prompt: string; maxTokens?: number }): Promise<LlmCompletion>;
}

/** Every adapter the runtime can construct, selected by {@link ProviderMode}. */
export type ProviderBundle = {
  payment: PaymentProvider;
  kyc: KycProvider;
  bankData: BankDataProvider;
  sms: SmsProvider;
  email: EmailProvider;
  llm: LlmProvider;
};
