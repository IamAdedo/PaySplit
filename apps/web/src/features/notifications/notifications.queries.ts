import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { TransactionSummary } from '@/lib/api';
import { formatKobo } from '@/lib/money';

import type { AppNotification } from './components/notification-links';

export const notificationKeys = {
  all: ['notifications'] as const,
  feed: () => [...notificationKeys.all, 'feed'] as const,
};

const humanize = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());

function toNotification(transaction: TransactionSummary): AppNotification {
  return {
    id: transaction.id,
    type: transaction.type,
    title: transaction.description,
    body: `${humanize(transaction.type)} · ${formatKobo(transaction.amountKobo)}`,
    read: false,
    createdAt: transaction.createdAt,
  };
}

/**
 * Our API has no user-facing notifications endpoint (apps/api only has the delivery
 * service), so the bell's feed is derived from recent transactions. Read state stays
 * local to the menu because there is nothing to persist it to.
 */
export function useNotificationsQuery(accessToken: string) {
  return useQuery({
    queryKey: notificationKeys.feed(),
    queryFn: async () => {
      const response = await api.transactions(accessToken, { limit: 8 });
      return response.data.items.map(toNotification);
    },
    enabled: accessToken !== '',
    // Keep the bell reasonably fresh without a websocket.
    refetchInterval: 60 * 1000,
  });
}
