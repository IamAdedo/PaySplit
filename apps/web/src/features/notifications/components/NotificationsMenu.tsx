'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { useAccessToken } from '@/lib/use-access-token';

import { useNotificationsQuery } from '../notifications.queries';
import { notificationTarget, timeAgo, type AppNotification } from './notification-links';

const BellIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

/** Header bell with the unread badge and a dropdown feed. */
export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useRouter();
  const accessToken = useAccessToken();
  const query = useNotificationsQuery(accessToken);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());

  const items: AppNotification[] = (query.data ?? []).map((notification) => ({
    ...notification,
    read: notification.read || readIds.has(notification.id),
  }));
  const unread = items.filter((notification) => !notification.read).length;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const markAllRead = () => {
    setReadIds(new Set((query.data ?? []).map((notification) => notification.id)));
  };

  const openNotification = (notification: AppNotification) => {
    setReadIds((current) => new Set(current).add(notification.id));
    const target = notificationTarget(notification);
    setOpen(false);
    if (target?.kind === 'route') navigate.push(target.to);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        aria-controls={open ? 'notifications-panel' : undefined}
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink hover:bg-surface-subtle"
      >
        <BellIcon />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#F04438] px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id="notifications-panel"
          role="region"
          aria-label="Notifications"
          className="absolute right-0 z-40 mt-2 w-[min(360px,calc(100vw-2rem))] origin-top-right animate-menu-in overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-medium text-brand hover:underline"
              >
                Mark all as read
              </button>
            )}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {query.isLoading ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">Loading…</p>
            ) : query.isError ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">
                Couldn&apos;t load notifications.
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">
                You&apos;re all caught up.
              </p>
            ) : (
              <ul>
                {items.map((n) => (
                  <li key={n.id} className="border-b border-surface-muted last:border-b-0">
                    <button
                      type="button"
                      onClick={() => openNotification(n)}
                      className={cn(
                        'flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-subtle',
                        !n.read && 'bg-brand-tint',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                          n.read ? 'bg-transparent' : 'bg-brand',
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">{n.title}</span>
                        <span className="mt-0.5 block text-xs leading-5 text-ink-secondary">
                          {n.body}
                        </span>
                        <span className="mt-1 block text-xs text-ink-muted">
                          {timeAgo(n.createdAt)}
                        </span>
                      </span>
                      {!n.read && <span className="sr-only">Unread</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
