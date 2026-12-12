import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminReconciliation } from './admin-reconciliation';

const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => mockRouter }));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const ENTRIES = [
  {
    id: 'a1',
    action: 'reconciliation.mismatch',
    entity: 'payout',
    entityId: 'p1',
    after: { providerStatus: 'success', localStatus: 'pending' },
    createdAt: '2026-01-07T10:00:00Z',
  },
  {
    id: 'a2',
    action: 'reconciliation.resolved',
    entity: 'payout',
    entityId: 'p0',
    after: { resolvedAuditId: 'a0' },
    createdAt: '2026-01-06T10:00:00Z',
  },
];

function renderReconciliation() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminReconciliation />
    </QueryClientProvider>,
  );
}

describe('AdminReconciliation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem('paysplit.admin', 'admin-token');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/admin/reconciliation/a1/resolve')) {
        return jsonResponse({ data: { id: 'a3', resolvedAuditId: 'a1' } });
      }
      if (target.includes('/admin/reconciliation')) return jsonResponse({ data: ENTRIES });
      return jsonResponse({ data: [] });
    });
  });

  it('lists mismatches with a resolve action only for open ones', async () => {
    renderReconciliation();

    expect(await screen.findByText('reconciliation.mismatch')).toBeInTheDocument();
    expect(screen.getByText('reconciliation.resolved')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Resolve' })).toHaveLength(1);
  });

  it('resolves an open mismatch', async () => {
    renderReconciliation();
    await screen.findByText('reconciliation.mismatch');

    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/admin/reconciliation/a1/resolve'),
      );
      expect(call).toBeTruthy();
      expect((call?.[1] as RequestInit).method).toBe('POST');
    });
    expect(await screen.findByText('Reconciliation item resolved')).toBeInTheDocument();
  });
});
