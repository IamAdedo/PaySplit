export interface AppNotification {
  id: string;
  /** The transaction type ("salary_credit", "wallet_allocation", ...). */
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

/** Where clicking a notification goes. Our API has no account-details notification target. */
export type NotificationTarget = { kind: 'route'; to: string } | null;

export function notificationTarget(notification: AppNotification): NotificationTarget {
  const type = notification.type.toLowerCase();
  if (/wallet/.test(type)) return { kind: 'route', to: '/wallet' };
  if (/beneficiar|transfer|salary|split|credit|payment/.test(type)) {
    return { kind: 'route', to: '/transactions' };
  }
  return null;
}

/** "2h ago", "Dec 8" */
export function timeAgo(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
