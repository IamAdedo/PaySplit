import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { TransactionSummary } from '@/lib/api';
import { paginate, type Page } from '@/lib/paginate';

import { toLedgerEntry, type LedgerEntry } from '@/features/destinations/types/ledger-entry';
import { toLinkedRule } from '@/features/split-rules/split-rule.types';

import {
  toWalletView,
  type CreateWalletDto,
  type UpdateWalletDto,
  type WalletActivityParams,
  type WalletTransactionParams,
  type WalletView,
} from './wallets.types';

export const walletKeys = {
  all: ['wallets'] as const,
  views: () => [...walletKeys.all, 'views'] as const,
  detail: (id: string) => [...walletKeys.all, 'detail', id] as const,
  activity: (params: WalletActivityParams) => [...walletKeys.all, 'activity', params] as const,
  transactions: (id: string, params: WalletTransactionParams) =>
    [...walletKeys.all, 'transactions', id, params] as const,
};

const PAGE_SIZE = 100;

async function loadTransactions(accessToken: string): Promise<TransactionSummary[]> {
  const response = await api.transactions(accessToken, { limit: PAGE_SIZE });
  return response.data.items;
}

const matchesSearch = (transaction: TransactionSummary, search: string): boolean => {
  if (!search) return true;
  const haystack = [
    transaction.destinationName ?? '',
    transaction.description,
    transaction.reference ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(search.toLowerCase());
};

/**
 * Our API has no /wallets/activity endpoint: the closest supported behaviour is the
 * unified transaction feed filtered to wallet entries.
 */
async function loadWalletActivity(
  accessToken: string,
  params: WalletActivityParams,
): Promise<Page<LedgerEntry>> {
  const transactions = await loadTransactions(accessToken);
  const walletTypes = new Set(['wallet_allocation', 'wallet_to_salary']);
  const filtered = transactions.filter((transaction) => {
    if (!walletTypes.has(transaction.type)) return false;
    if (params.direction === 'in' && transaction.type !== 'wallet_allocation') return false;
    if (params.direction === 'out' && transaction.type !== 'wallet_to_salary') return false;
    return matchesSearch(transaction, params.search ?? '');
  });
  return paginate(
    filtered.map((transaction) => toLedgerEntry(transaction)),
    params.page,
    params.limit,
  );
}

/**
 * Our API has no /wallets/:id/transactions endpoint: filter the unified feed by the
 * wallet's name (the API puts it in `destinationName` for allocations and moves).
 */
async function loadWalletTransactions(
  accessToken: string,
  wallet: WalletView,
  params: WalletTransactionParams,
): Promise<Page<LedgerEntry>> {
  const transactions = await loadTransactions(accessToken);
  const filtered = transactions.filter((transaction) => {
    if (transaction.destinationName !== wallet.name) return false;
    if (transaction.type !== 'wallet_allocation' && transaction.type !== 'wallet_to_salary') {
      return false;
    }
    if (params.filter === 'allocated' && transaction.type !== 'wallet_allocation') return false;
    if (params.filter === 'moved' && transaction.type !== 'wallet_to_salary') return false;
    return matchesSearch(transaction, params.search ?? '');
  });
  return paginate(
    filtered.map((transaction) => toLedgerEntry(transaction)),
    params.page,
    params.limit,
  );
}

/** Same request as useWalletsQuery, normalised for the wallet cards. */
export function useWalletViewsQuery(accessToken: string) {
  return useQuery({
    queryKey: walletKeys.views(),
    queryFn: async (): Promise<WalletView[]> => {
      const [wallets, rules] = await Promise.all([
        api.wallets(accessToken),
        api.splitRules(accessToken),
      ]);
      const rulesByDestination = new Map(rules.data.map((rule) => [rule.destinationId, rule]));
      return wallets.data.map((wallet) =>
        toWalletView(wallet, toLinkedRule(rulesByDestination.get(wallet.id))),
      );
    },
    enabled: accessToken !== '',
  });
}

export function useWalletQuery(accessToken: string, id: string) {
  return useQuery({
    queryKey: walletKeys.detail(id),
    queryFn: async (): Promise<WalletView> => {
      const [wallet, rules] = await Promise.all([
        api.wallet(accessToken, id),
        api.splitRules(accessToken),
      ]);
      const rule = rules.data.find(
        (candidate) => candidate.destinationType === 'wallet' && candidate.destinationId === id,
      );
      return toWalletView(wallet.data, toLinkedRule(rule));
    },
    enabled: accessToken !== '' && id !== '',
  });
}

export function useWalletActivityQuery(accessToken: string, params: WalletActivityParams) {
  return useQuery({
    queryKey: walletKeys.activity(params),
    queryFn: () => loadWalletActivity(accessToken, params),
    enabled: accessToken !== '',
    placeholderData: keepPreviousData,
  });
}

export function useWalletTransactionsQuery(
  accessToken: string,
  wallet: WalletView | undefined,
  params: WalletTransactionParams,
) {
  return useQuery({
    queryKey: walletKeys.transactions(wallet?.id ?? '', params),
    queryFn: () => loadWalletTransactions(accessToken, wallet as WalletView, params),
    enabled: accessToken !== '' && wallet !== undefined,
    placeholderData: keepPreviousData,
  });
}

/** Totals for the detail stat cards: our API doesn't return them on the wallet. */
export function useWalletTotalsQuery(accessToken: string, wallet: WalletView | undefined) {
  return useQuery({
    queryKey: [...walletKeys.detail(wallet?.id ?? ''), 'totals'],
    queryFn: async () => {
      const transactions = await loadTransactions(accessToken);
      const owned = transactions.filter(
        (transaction) => transaction.destinationName === wallet?.name,
      );
      return {
        allocated: owned
          .filter((transaction) => transaction.type === 'wallet_allocation')
          .reduce((total, transaction) => total + transaction.amountKobo, 0),
        movedBack: owned
          .filter((transaction) => transaction.type === 'wallet_to_salary')
          .reduce((total, transaction) => total + transaction.amountKobo, 0),
      };
    },
    enabled: accessToken !== '' && wallet !== undefined,
  });
}

export function useCreateWalletMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateWalletDto) => api.createWallet(accessToken, dto),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.all }),
  });
}

export function useUpdateWalletMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dto }: UpdateWalletDto & { id: string }) =>
      api.updateWallet(accessToken, id, dto),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.all }),
  });
}

export function useDeleteWalletMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteWallet(accessToken, id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: walletKeys.detail(id) });
      // Its split rule is deleted with it once the API allows the delete.
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: walletKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['split-rules'] }),
      ]);
    },
  });
}

/** Moving money changes the wallet, the salary account balance and the transaction history. */
export function useMoveWalletFundsMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      api.moveWalletFunds(accessToken, id, { amountKobo: amount }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: walletKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['salary-account'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      ]),
  });
}
