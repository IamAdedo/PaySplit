import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminPayouts } from './admin-payouts';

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

const PAYOUTS = [
  {
    id: 'p1',
    cycleId: 'c1',
    destinationId: 'd1',
    reference: 'pay_ref_1',
    amountKobo: 10_000_00,
    feeKobo: 50_00,
    status: 'failed_retryable',
    providerRef: null,
    firstAttemptAt: '2026-01-05T10:00:00Z',
    attempts: 2,
    createdAt: '2026-01-05T09:00:00Z',
  },
  {
    id: 'p2',
    cycleId: 'c2',
    destinationId: 'd2',
    reference: 'pay_ref_2',
    amountKobo: 20_000_00,
    feeKobo: 50_00,
    status: 'success',
    providerRef: 'prov_2',
    firstAttemptAt: '2026-01-06T10:00:00Z',
    attempts: 1,
    createdAt: '2026-01-06T09:00:00Z',
  },
];

function renderPayouts() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminPayouts />
    </QueryClientProvider>,
  );
}

describe('AdminPayouts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem('paysplit.admin', 'admin-token');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/admin/payouts/p1/retry')) {
        return jsonResponse({
          data: { id: 'p1', status: 'failed_retryable', reference: 'pay_ref_1' },
        });
      }
      if (target.includes('/admin/payouts')) {
        const status = /[?&]status=([^&]+)/.exec(target)?.[1];
        return jsonResponse({
          data: status ? PAYOUTS.filter((payout) => payout.status === status) : PAYOUTS,
        });
      }
      return jsonResponse({ data: [] });
    });
  });

  it('lists payouts and only offers a retry for retryable ones', async () => {
    renderPayouts();

    expect(await screen.findByText('pay_ref_1')).toBeInTheDocument();
    expect(screen.getByText('pay_ref_2')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
  });

  it('retries a failed payout', async () => {
    renderPayouts();
    await screen.findByText('pay_ref_1');

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/admin/payouts/p1/retry'),
      );
      expect(call).toBeTruthy();
      expect((call?.[1] as RequestInit).method).toBe('POST');
    });
    expect(
      await screen.findByText('Payout queued for retry with its original reference'),
    ).toBeInTheDocument();
  });
});
