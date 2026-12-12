import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminOverview } from './admin-overview';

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

const USERS = [
  {
    id: 'u1',
    email: 'ada@example.test',
    phone: '08011111111',
    status: 'active',
    kycStatus: 'verified',
    createdAt: '2026-01-02T10:00:00Z',
  },
  {
    id: 'u2',
    email: 'bode@example.test',
    phone: '08022222222',
    status: 'active',
    kycStatus: 'unverified',
    createdAt: '2026-01-03T10:00:00Z',
  },
];

const CYCLES = [
  {
    id: 'c1',
    userId: 'u1',
    userEmail: 'ada@example.test',
    period: '2026-01-01',
    status: 'paused_by_admin',
    incomeKobo: 50_000_00,
    totalDebitKobo: 40_000_00,
    executeAt: null,
    completedAt: null,
    createdAt: '2026-01-05T10:00:00Z',
    payouts: ['pending'],
  },
];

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
    firstAttemptAt: null,
    attempts: 2,
    createdAt: '2026-01-05T09:00:00Z',
  },
];

const PAYINS = [
  {
    id: 'pi1',
    userId: 'u1',
    reference: 'pyin_1',
    amountKobo: 100_000_00,
    status: 'pending',
    executionId: null,
    createdAt: '2026-01-04T10:00:00Z',
  },
];

function renderOverview() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminOverview />
    </QueryClientProvider>,
  );
}

describe('AdminOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem('paysplit.admin', 'admin-token');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.endsWith('/admin/users')) return jsonResponse({ data: USERS });
      if (target.includes('/admin/cycles')) return jsonResponse({ data: CYCLES });
      if (target.includes('/admin/payouts')) return jsonResponse({ data: PAYOUTS });
      if (target.includes('/admin/salary-payins')) return jsonResponse({ data: PAYINS });
      return jsonResponse({ data: [] });
    });
  });

  it('summarises the platform and flags work that needs attention', async () => {
    renderOverview();

    expect(await screen.findByText('ada@example.test')).toBeInTheDocument();
    expect(screen.getByText('Total Users')).toBeInTheDocument();
    expect(screen.getByText('Verified Users')).toBeInTheDocument();
    expect(screen.getByText('Active Cycles')).toBeInTheDocument();
    expect(screen.getByText('Payouts to Retry')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: '1 cycle needs attention.' })).toHaveAttribute(
      'href',
      '/admin/cycles',
    );
    expect(screen.getByRole('link', { name: '1 payout waiting for retry.' })).toHaveAttribute(
      'href',
      '/admin/payouts',
    );

    expect(screen.getByText('pyin_1')).toBeInTheDocument();
  });
});
