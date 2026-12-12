import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { SplitRulesPage } from './SplitRulesPage';

// A stable router object: a fresh one per render can retrigger token effects.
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

const emptyResponse = (status = 204): Response =>
  ({ ok: true, status, text: async () => '' }) as Response;

const ACTIVE_RULE = {
  id: 'r1',
  name: 'Rent',
  destinationType: 'beneficiary',
  destinationId: 'b1',
  destinationName: 'Landlord',
  kind: 'fixed',
  value: 5_000_000,
  priority: 1,
  status: 'active',
  createdAt: '2026-01-10T09:00:00.000Z',
};

const PAUSED_RULE = {
  ...ACTIVE_RULE,
  id: 'r2',
  name: 'Trip Fund',
  destinationType: 'wallet',
  destinationId: 'w1',
  destinationName: 'Trip Fund',
  kind: 'percent',
  value: 2000,
  status: 'paused',
};

const PLAN = {
  id: 'p1',
  version: 1,
  status: 'active',
  paydayDay: 25,
  windowDays: 3,
  expectedKobo: 100_000_000,
  keepMinimumKobo: 0,
  cancelWindowMinutes: 60,
  rules: [],
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SplitRulesPage />
    </QueryClientProvider>,
  );
}

describe('SplitRulesPage', () => {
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
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith('/split-rules/r1/pause') && init?.method === 'POST') {
        return jsonResponse({ data: { ...ACTIVE_RULE, status: 'paused' } });
      }
      if (target.endsWith('/split-rules/r2/activate') && init?.method === 'POST') {
        return jsonResponse({ data: { ...PAUSED_RULE, status: 'active' } });
      }
      if (target.includes('/split-rules/') && init?.method === 'DELETE') {
        return emptyResponse();
      }
      if (target.endsWith('/split-rules')) {
        return jsonResponse({ data: [ACTIVE_RULE, PAUSED_RULE] });
      }
      if (target.endsWith('/plan')) return jsonResponse({ data: PLAN });
      if (target.includes('/wallets')) return jsonResponse({ data: [] });
      if (target.includes('/beneficiaries')) return jsonResponse({ data: [] });
      return jsonResponse({ data: [] });
    });
  });

  it('lists the rules and the allocation summary', async () => {
    renderPage();

    expect(await screen.findByText('All Salary Rules')).toBeInTheDocument();
    expect((await screen.findAllByText('Rent')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Trip Fund').length).toBeGreaterThan(0);
    // Baseline lives on the plan; the allocation is derived from the rules.
    expect(await screen.findByText('₦1,000,000')).toBeInTheDocument();
  });

  it('filters the table by status tab', async () => {
    renderPage();
    await screen.findAllByText('Rent');

    await userEvent.click(screen.getByRole('tab', { name: 'Paused' }));

    expect(screen.queryByText('Rent')).not.toBeInTheDocument();
    expect(screen.getAllByText('Trip Fund').length).toBeGreaterThan(0);
  });

  it('pauses a rule through the API', async () => {
    renderPage();
    await screen.findAllByText('Rent');

    await userEvent.click(screen.getAllByRole('button', { name: 'Pause Rent' })[0]!);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/split-rules\/r1\/pause$/),
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });

  it('deletes a rule after confirming', async () => {
    renderPage();
    await screen.findAllByText('Rent');

    await userEvent.click(screen.getAllByRole('button', { name: 'Delete Rent' })[0]!);
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Delete "Rent"?');
    await userEvent.click(screen.getByRole('button', { name: 'Delete rule' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/split-rules\/r1$/),
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
  });

  it('opens the create modal from Add New Rule', async () => {
    renderPage();
    await screen.findAllByText('Rent');

    await userEvent.click(screen.getByRole('button', { name: /Add New Rule/ }));

    expect(await screen.findByRole('dialog', { name: 'Create Split Rule' })).toBeInTheDocument();
  });
});
