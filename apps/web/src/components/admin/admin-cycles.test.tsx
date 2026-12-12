import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminCycles } from './admin-cycles';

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
  {
    id: 'c2',
    userId: 'u2',
    userEmail: 'bode@example.test',
    period: '2026-01-01',
    status: 'completed',
    incomeKobo: 80_000_00,
    totalDebitKobo: 70_000_00,
    executeAt: null,
    completedAt: '2026-01-06T10:00:00Z',
    createdAt: '2026-01-06T09:00:00Z',
    payouts: ['success', 'success'],
  },
];

function renderCycles() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminCycles />
    </QueryClientProvider>,
  );
}

describe('AdminCycles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem('paysplit.admin', 'admin-token');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/admin/cycles/c1/resume')) {
        return jsonResponse({ data: { id: 'c1', status: 'awaiting_income' } });
      }
      if (target.includes('/admin/cycles')) {
        const status = /[?&]status=([^&]+)/.exec(target)?.[1];
        return jsonResponse({
          data: status ? CYCLES.filter((cycle) => cycle.status === status) : CYCLES,
        });
      }
      return jsonResponse({ data: [] });
    });
  });

  it('lists cycles and filters them by status', async () => {
    renderCycles();

    expect(await screen.findByText('ada@example.test')).toBeInTheDocument();
    expect(screen.getByText('bode@example.test')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'completed' } });
    expect(await screen.findByText('bode@example.test')).toBeInTheDocument();
    expect(screen.queryByText('ada@example.test')).not.toBeInTheDocument();
  });

  it('resumes a cycle paused by the kill switch', async () => {
    renderCycles();
    await screen.findByText('ada@example.test');

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/admin/cycles/c1/resume'),
      );
      expect(call).toBeTruthy();
      expect((call?.[1] as RequestInit).method).toBe('POST');
    });
  });
});
