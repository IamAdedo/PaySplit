import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminPayins } from './admin-payins';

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

function renderPayins() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminPayins />
    </QueryClientProvider>,
  );
}

describe('AdminPayins', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem('paysplit.admin', 'admin-token');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith('/admin/users')) return jsonResponse({ data: USERS });
      if (target.includes('/admin/salary-payins')) {
        if (init?.method === 'POST') {
          return jsonResponse({
            data: { id: 'pi2', reference: 'pyin_2', amountKobo: 5_000_000, status: 'pending' },
          });
        }
        return jsonResponse({ data: PAYINS });
      }
      return jsonResponse({ data: [] });
    });
  });

  it('lists pay-ins and resolves their user email', async () => {
    renderPayins();

    expect(await screen.findByText('pyin_1')).toBeInTheDocument();
    expect(screen.getAllByText('ada@example.test').length).toBeGreaterThan(0);
  });

  it('queues a salary pay-in for a verified user', async () => {
    renderPayins();
    await screen.findByText('pyin_1');

    fireEvent.change(screen.getByLabelText('Verified user'), { target: { value: 'u1' } });
    fireEvent.change(screen.getByLabelText('Amount (NGN)'), { target: { value: '50000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Queue pay-in' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/admin/salary-payins') &&
          (init as RequestInit | undefined)?.method === 'POST',
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({
        userId: 'u1',
        amountKobo: 5_000_000,
      });
    });
    expect(await screen.findByText('Salary pay-in queued for the worker')).toBeInTheDocument();
  });
});
