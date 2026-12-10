import type { PaymentProvider } from './interfaces';

export type RawProviderEvent = {
  provider: string;
  headers: Record<string, string | undefined>;
  rawBody: Buffer | string;
};

export class ProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderError';
  }
}

export class UnsupportedRegionError extends ProviderError {
  constructor(country: string) {
    super(`unsupported region: ${country}`);
    this.name = 'UnsupportedRegionError';
  }
}

// ---------------------------------------------------------------------------
// Verification (KYC) port
// ---------------------------------------------------------------------------

export type VerificationIdentifierType = 'bvn' | 'nin';

export const VERIFICATION_STATUSES = ['pending', 'in_review', 'approved', 'rejected'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

/** Maps any provider status to the one internal verification status set. */
export function normalizeVerificationStatus(raw: string): VerificationStatus {
  const value = raw.trim().toLowerCase();
  if (value === 'approved' || value === 'verified' || value === 'success') return 'approved';
  if (value === 'rejected' || value === 'failed' || value === 'declined') return 'rejected';
  if (value === 'in_review' || value === 'pending_review' || value === 'processing')
    return 'in_review';
  return 'pending';
}

export type KycStartInput = {
  userId: string;
  identifierType: VerificationIdentifierType;
  identifier: string;
  firstName?: string;
  lastName?: string;
};

export type KycStartResult = {
  reference: string;
  status: VerificationStatus;
  legalName?: string;
};

export type KycStatusResult = {
  reference: string;
  status: VerificationStatus;
  legalName?: string;
  reasons?: string[];
};

/** Port for identity verification + liveness providers (Nigeria adapter today). */
export interface VerificationProvider {
  startKyc(input: KycStartInput): Promise<KycStartResult>;
  getStatus(reference: string): Promise<KycStatusResult>;
  handleWebhook(event: RawProviderEvent): Promise<KycStatusResult>;
}

/** Optional provider capability: a separate liveness stage. */
export interface LivenessCapableVerificationProvider extends VerificationProvider {
  startLiveness(input: { reference: string }): Promise<{ status: VerificationStatus }>;
}

// ---------------------------------------------------------------------------
// Payments port
// ---------------------------------------------------------------------------

export const NORMALIZED_TRANSFER_STATUSES = ['pending', 'success', 'failed', 'retrying'] as const;
export type NormalizedTransferStatus = (typeof NORMALIZED_TRANSFER_STATUSES)[number];

/** Maps any provider transfer status to the one internal transfer status set. */
export function normalizeTransferStatus(raw: string): NormalizedTransferStatus {
  const value = raw.trim().toLowerCase();
  if (value === 'success' || value === 'successful' || value === 'completed') return 'success';
  if (value === 'failed' || value === 'reversed' || value === 'declined') return 'failed';
  if (value === 'retrying' || value === 'retry') return 'retrying';
  return 'pending';
}

export type PayInInput = {
  userId: string;
  amountKobo: number;
  reference: string;
  narration?: string;
};

export type VirtualAccount = {
  accountName: string;
  accountNumber: string;
  bankName: string;
  providerRef: string;
};

/** Optional provider capability: dedicated virtual salary collection accounts. */
export interface VirtualAccountProvider {
  createVirtualAccount(input: { userId: string; name?: string }): Promise<VirtualAccount>;
}

export type PayInResult = {
  reference: string;
  status: NormalizedTransferStatus;
  providerRef: string;
  amountKobo: number;
};

export type PaymentWebhookEvent = {
  reference: string;
  status: NormalizedTransferStatus;
  kind: 'payin' | 'transfer';
};

// ---------------------------------------------------------------------------
// Region router
// ---------------------------------------------------------------------------

export type RegionAdapters = {
  verification: VerificationProvider;
  payments: PaymentProvider;
};

/**
 * Selects the adapter set for a user's country (or account type). The product
 * is Nigeria-only, so only `NG` is registered in the app, but the seam keeps
 * the vendor-independent core free of any provider import.
 */
export class RegionRouter {
  private readonly regions = new Map<string, RegionAdapters>();

  register(country: string, adapters: RegionAdapters): this {
    this.regions.set(country.trim().toUpperCase(), adapters);
    return this;
  }

  select(input: { country: string }): RegionAdapters {
    const adapters = this.regions.get(input.country.trim().toUpperCase());
    if (!adapters) {
      throw new UnsupportedRegionError(input.country);
    }
    return adapters;
  }
}
