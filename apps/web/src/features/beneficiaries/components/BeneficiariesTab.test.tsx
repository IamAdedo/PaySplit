import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { BeneficiariesTab } from './BeneficiariesTab';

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

const BENEFICIARY = {
  id: 'b1',
  name: 'Mum',
  category: 'family',
  bankCode: '058',
  accountName: 'ADAEZE OKAFOR',
  maskedAccountNumber: '****6789',
  narration: 'Monthly support',
  createdAt: '2026-01-02T00:00:00.000Z',
};

function renderTab() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BeneficiariesTab />
    </QueryClientProvider>,
  );
}

describe('BeneficiariesTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    tokenStorage.set({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [], nextCursor: null } });
      }
      if (target.includes('/split-rules')) return jsonResponse({ data: [] });
      if (target.includes('/beneficiaries')) return jsonResponse({ data: [] });
      if (target.includes('/banks')) return jsonResponse({ data: [] });
      return jsonResponse({ data: [] });
    });
  });

  it('shows the empty state', async () => {
    renderTab();
    expect(await screen.findByText('No beneficiaries yet')).toBeInTheDocument();
  });

  it('lists beneficiaries and opens the add modal', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [], nextCursor: null } });
      }
      if (target.includes('/split-rules')) return jsonResponse({ data: [] });
      if (target.includes('/beneficiaries')) return jsonResponse({ data: [BENEFICIARY] });
      if (target.includes('/banks'))
        return jsonResponse({ data: [{ code: '058', name: 'Guaranty Trust Bank' }] });
      return jsonResponse({ data: [] });
    });
    renderTab();

    expect((await screen.findAllByText('ADAEZE OKAFOR')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('****6789').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Family').length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: /Add beneficiary/ }));
    expect(
      await screen.findByRole('dialog', { name: 'Add Recipient/Beneficiary' }),
    ).toBeInTheDocument();
  });
});
