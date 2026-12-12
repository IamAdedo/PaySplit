import type { BeneficiarySummary } from '@/lib/api';

import type { LinkedRule } from '@/features/split-rules/split-rule.types';
import { capitalize } from '@/features/wallets/wallets.types';

/** What the beneficiary table and detail page render. Amounts in kobo. */
export interface BeneficiaryView {
  id: string;
  /** The user's label for the beneficiary ("Mum"). */
  name: string;
  accountName: string;
  bankName?: string;
  bankCode: string;
  /** As sent by the API (it is already masked). */
  maskedAccountNumber: string;
  category?: string;
  categoryName?: string;
  narration?: string | null;
  /** Always 'active': our API has no pause/resume for beneficiaries. */
  status: 'active' | 'paused' | string;
  nextSplitAt?: string;
  createdAt?: string;
  totalAllocated?: number;
  linkedRule: LinkedRule | null;
}

/** Our BeneficiarySummary → the reference BeneficiaryView. */
export function toBeneficiaryView(
  beneficiary: BeneficiarySummary,
  bankName?: string,
  linkedRule: LinkedRule | null = null,
): BeneficiaryView {
  return {
    id: beneficiary.id,
    name: beneficiary.name,
    accountName: beneficiary.accountName,
    bankName,
    bankCode: beneficiary.bankCode,
    maskedAccountNumber: beneficiary.maskedAccountNumber,
    category: beneficiary.category,
    categoryName: capitalize(beneficiary.category),
    narration: beneficiary.narration,
    status: 'active',
    createdAt: beneficiary.createdAt,
    linkedRule,
  };
}

export interface BeneficiaryListParams {
  page?: number;
  limit?: number;
  status?: 'all' | 'active' | 'paused';
  search?: string;
}

export interface CreateBeneficiaryDto {
  name: string;
  category: string;
  bankCode: string;
  accountNumber: string;
  narration?: string;
}

export interface UpdateBeneficiaryDto {
  name?: string;
  category?: string;
  narration?: string | null;
  bankCode?: string;
  accountNumber?: string;
}

export interface BeneficiaryTransactionParams {
  page?: number;
  limit?: number;
  search?: string;
}
