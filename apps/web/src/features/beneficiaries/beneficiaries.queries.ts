import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { TransactionSummary } from '@/lib/api';
import { paginate, type Page } from '@/lib/paginate';

import { toLedgerEntry, type LedgerEntry } from '@/features/destinations/types/ledger-entry';
import { toLinkedRule } from '@/features/split-rules/split-rule.types';

import {
  toBeneficiaryView,
  type BeneficiaryListParams,
  type BeneficiaryTransactionParams,
  type BeneficiaryView,
  type CreateBeneficiaryDto,
  type UpdateBeneficiaryDto,
} from './beneficiaries.types';

export const beneficiaryKeys = {
  all: ['beneficiaries'] as const,
  views: () => [...beneficiaryKeys.all, 'views'] as const,
  detail: (id: string) => [...beneficiaryKeys.all, 'detail', id] as const,
  transactions: (id: string, params: BeneficiaryTransactionParams) =>
    [...beneficiaryKeys.all, 'transactions', id, params] as const,
  totals: (id: string) => [...beneficiaryKeys.all, 'totals', id] as const,
};

export const bankKeys = { all: ['banks'] as const };

/** Nigerian banks for the "Bank Name" dropdown (the backend caches them too). */
export function useBanksQuery() {
  return useQuery({
    queryKey: bankKeys.all,
    queryFn: () => api.banks(),
    staleTime: 24 * 60 * 60 * 1000,
  });
}

async function loadTransactions(accessToken: string): Promise<TransactionSummary[]> {
  const response = await api.transactions(accessToken, { limit: 100 });
  return response.data.items;
}

const matchesSearch = (beneficiary: BeneficiaryView, search: string): boolean => {
  if (!search) return true;
  const haystack = [
    beneficiary.name,
    beneficiary.accountName,
    beneficiary.bankName ?? '',
    beneficiary.maskedAccountNumber,
    beneficiary.categoryName ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(search.toLowerCase());
};

/** The "All Beneficiary" table: one page, with totals for "Showing 5 of 7". */
export function useBeneficiaryPageQuery(accessToken: string, params: BeneficiaryListParams) {
  return useQuery({
    queryKey: [...beneficiaryKeys.views(), 'page', params],
    queryFn: async (): Promise<Page<BeneficiaryView>> => {
      const [beneficiaries, rules, banks] = await Promise.all([
        api.beneficiaries(accessToken),
        api.splitRules(accessToken),
        api.banks(),
      ]);
      const bankNames = new Map(banks.data.map((bank) => [bank.code, bank.name]));
      const rulesByDestination = new Map(rules.data.map((rule) => [rule.destinationId, rule]));
      const filtered = beneficiaries.data
        .map((beneficiary) =>
          toBeneficiaryView(
            beneficiary,
            bankNames.get(beneficiary.bankCode),
            toLinkedRule(rulesByDestination.get(beneficiary.id)),
          ),
        )
        .filter((beneficiary) => {
          if (params.status === 'active' && beneficiary.status !== 'active') return false;
          if (params.status === 'paused' && beneficiary.status !== 'paused') return false;
          return matchesSearch(beneficiary, params.search ?? '');
        });
      return paginate(filtered, params.page, params.limit);
    },
    enabled: accessToken !== '',
    placeholderData: keepPreviousData,
  });
}

export function useBeneficiaryQuery(accessToken: string, id: string) {
  return useQuery({
    queryKey: beneficiaryKeys.detail(id),
    queryFn: async (): Promise<BeneficiaryView> => {
      const [beneficiary, rules, banks] = await Promise.all([
        api.beneficiary(accessToken, id),
        api.splitRules(accessToken),
        api.banks(),
      ]);
      const rule = rules.data.find(
        (candidate) =>
          candidate.destinationType === 'beneficiary' && candidate.destinationId === id,
      );
      return toBeneficiaryView(
        beneficiary.data,
        banks.data.find((bank) => bank.code === beneficiary.data.bankCode)?.name,
        toLinkedRule(rule),
      );
    },
    enabled: accessToken !== '' && id !== '',
  });
}

/**
 * Our API has no /beneficiaries/:id/transactions endpoint: filter the unified feed by
 * the beneficiary's name (the API puts it in `destinationName` for payouts).
 */
async function loadBeneficiaryTransactions(
  accessToken: string,
  beneficiary: BeneficiaryView,
  params: BeneficiaryTransactionParams,
): Promise<Page<LedgerEntry>> {
  const transactions = await loadTransactions(accessToken);
  const search = params.search?.toLowerCase() ?? '';
  const filtered = transactions.filter((transaction) => {
    if (transaction.type !== 'beneficiary_transfer') return false;
    if (transaction.destinationName !== beneficiary.name) return false;
    if (!search) return true;
    return [transaction.destinationName ?? '', transaction.description, transaction.reference ?? '']
      .join(' ')
      .toLowerCase()
      .includes(search);
  });
  return paginate(
    filtered.map((transaction) => toLedgerEntry(transaction, 'out')),
    params.page,
    params.limit,
  );
}

export function useBeneficiaryTransactionsQuery(
  accessToken: string,
  beneficiary: BeneficiaryView | undefined,
  params: BeneficiaryTransactionParams,
) {
  return useQuery({
    queryKey: beneficiaryKeys.transactions(beneficiary?.id ?? '', params),
    queryFn: () => loadBeneficiaryTransactions(accessToken, beneficiary as BeneficiaryView, params),
    enabled: accessToken !== '' && beneficiary !== undefined,
    placeholderData: keepPreviousData,
  });
}

/** Totals for the detail stat card: our API doesn't return them on the beneficiary. */
export function useBeneficiaryTotalsQuery(
  accessToken: string,
  beneficiary: BeneficiaryView | undefined,
) {
  return useQuery({
    queryKey: beneficiaryKeys.totals(beneficiary?.id ?? ''),
    queryFn: async () => {
      const transactions = await loadTransactions(accessToken);
      const allocated = transactions
        .filter(
          (transaction) =>
            transaction.type === 'beneficiary_transfer' &&
            transaction.destinationName === beneficiary?.name,
        )
        .reduce((total, transaction) => total + transaction.amountKobo, 0);
      return { allocated };
    },
    enabled: accessToken !== '' && beneficiary !== undefined,
  });
}

export function useCreateBeneficiaryMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateBeneficiaryDto) => api.createBeneficiary(accessToken, dto),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: beneficiaryKeys.all }),
  });
}

export function useUpdateBeneficiaryMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dto }: UpdateBeneficiaryDto & { id: string }) =>
      api.updateBeneficiary(accessToken, id, dto),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: beneficiaryKeys.all }),
  });
}

export function useDeleteBeneficiaryMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteBeneficiary(accessToken, id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: beneficiaryKeys.detail(id) });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: beneficiaryKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['split-rules'] }),
      ]);
    },
  });
}
