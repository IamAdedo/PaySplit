import type { WalletSummary } from '@/lib/api';

import { toLinkedRule, type LinkedRule } from '@/features/split-rules/split-rule.types';

/** Accent colours used by the wallet cards (the API has no colour field). */
export const ACCENT_COLORS = [
  'green',
  'orange',
  'purple',
  'blue',
  'red',
  'yellow',
  'teal',
  'pink',
] as const;
export type AccentColor = (typeof ACCENT_COLORS)[number];

export const ACCENT_COLOR_HEX: Record<AccentColor, string> = {
  green: '#4CAF50',
  orange: '#F79009',
  purple: '#7A5AF8',
  blue: '#26A4FF',
  red: '#F04438',
  yellow: '#FDB022',
  teal: '#15B79E',
  pink: '#EE46BC',
};

/** Our API stores a category slug, not a colour: map it to the design's accents. */
export const CATEGORY_ACCENTS: Record<string, AccentColor> = {
  savings: 'green',
  emergency: 'orange',
  rent: 'purple',
  bills: 'blue',
  education: 'teal',
  travel: 'pink',
  investment: 'yellow',
  other: 'blue',
  family: 'green',
  personal: 'purple',
  utilities: 'blue',
};

/** What the wallet cards and the wallet detail page render. Amounts in kobo. */
export interface WalletView {
  id: string;
  name: string;
  category: string;
  categoryName: string;
  accentColor: AccentColor;
  /** null = "No targeted amount". */
  targetAmount: number | null;
  balance: number;
  /** 0-100, or null without a target. */
  progressPercent: number | null;
  createdAt?: string;
  totalAllocated?: number;
  totalMovedBack?: number;
  linkedRule: LinkedRule | null;
}

export const capitalize = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

/** Our WalletSummary → the reference WalletView. */
export function toWalletView(
  wallet: WalletSummary,
  linkedRule: LinkedRule | null = null,
): WalletView {
  const targetAmount =
    wallet.targetKobo !== null && wallet.targetKobo > 0 ? wallet.targetKobo : null;
  return {
    id: wallet.id,
    name: wallet.name,
    category: wallet.category,
    categoryName: capitalize(wallet.category),
    accentColor: CATEGORY_ACCENTS[wallet.category] ?? 'blue',
    targetAmount,
    balance: wallet.balanceKobo,
    progressPercent:
      targetAmount === null || wallet.targetProgressBps === null
        ? null
        : Math.min(100, Math.max(0, Math.round(wallet.targetProgressBps / 100))),
    createdAt: wallet.createdAt,
    linkedRule,
  };
}

/** POST /wallets on our API: category slug + optional kobo target. */
export interface CreateWalletDto {
  name: string;
  category: string;
  targetKobo?: number;
  description?: string;
}

export type UpdateWalletDto = Partial<CreateWalletDto>;

export type WalletActivityDirection = 'all' | 'in' | 'out';
export type WalletTransactionFilter = 'all' | 'allocated' | 'moved';

export interface WalletActivityParams {
  page?: number;
  limit?: number;
  direction?: WalletActivityDirection;
  search?: string;
}

export interface WalletTransactionParams {
  page?: number;
  limit?: number;
  filter?: WalletTransactionFilter;
  search?: string;
}

export { toLinkedRule };
