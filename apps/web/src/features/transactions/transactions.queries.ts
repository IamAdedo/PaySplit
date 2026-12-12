import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { paginate, type Page } from '@/lib/paginate';

import {
  toApiTransactionType,
  toTransactionView,
  type TransactionFilters,
  type TransactionListParams,
  type TransactionView,
} from './transaction.types';

export const transactionKeys = {
  all: ['transactions'] as const,
  list: (params: TransactionListParams) => [...transactionKeys.all, 'list', params] as const,
  detail: (id: string) => [...transactionKeys.all, 'detail', id] as const,
};

const FEED_LIMIT = 100;

/**
 * Our API is a cursor feed with no search and no total count: load the newest
 * page (100) and filter/page in the browser, like the wallets and beneficiaries
 * features. Type filtering happens here too, so the wallet tab can include both
 * wallet allocations and wallet → salary moves.
 */
export function useTransactionsQuery(accessToken: string, params: TransactionListParams) {
  return useQuery({
    queryKey: transactionKeys.list(params),
    queryFn: async (): Promise<Page<TransactionView>> => {
      const response = await api.transactions(accessToken, {
        from: params.from,
        to: params.to,
        limit: FEED_LIMIT,
      });
      const search = params.search?.toLowerCase() ?? '';
      const filtered = response.data.items.map(toTransactionView).filter((tx) => {
        if (params.type && params.type !== 'all' && tx.kind !== params.type) return false;
        if (params.direction && params.direction !== 'all' && tx.direction !== params.direction)
          return false;
        if (params.status && tx.status !== params.status) return false;
        if (!search) return true;
        return [tx.title, tx.reference, tx.destinationName ?? '', tx.category ?? '']
          .join(' ')
          .toLowerCase()
          .includes(search);
      });
      return paginate(filtered, params.page, params.limit);
    },
    enabled: accessToken !== '',
    placeholderData: keepPreviousData,
  });
}

export function useTransactionQuery(accessToken: string, id: string | null) {
  return useQuery({
    queryKey: transactionKeys.detail(id ?? ''),
    queryFn: async (): Promise<TransactionView> =>
      toTransactionView((await api.transaction(accessToken, id ?? '')).data),
    enabled: accessToken !== '' && Boolean(id),
  });
}

function saveText(text: string, filename: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before revoking.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Export Statement CSV": downloads the statement for the given filters. */
export function useExportTransactionsMutation(accessToken: string) {
  return useMutation({
    mutationFn: async (filters: TransactionFilters) => ({
      text: await api.exportTransactionsCsv(accessToken, {
        type: toApiTransactionType(filters.type),
        from: filters.from,
        to: filters.to,
      }),
      filename: 'paysplit-transactions.csv',
    }),
    onSuccess: ({ text, filename }) => saveText(text, filename),
  });
}
