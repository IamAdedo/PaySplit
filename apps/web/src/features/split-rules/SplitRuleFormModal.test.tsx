import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { SplitRuleFormModal } from './SplitRuleFormModal';
import type { LinkedRule } from './split-rule.types';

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

const RULE_SUMMARY = {
  id: 'r1',
  name: 'Trip Fund',
  destinationType: 'wallet',
  destinationId: 'w1',
  destinationName: 'Trip Fund',
  kind: 'percent',
  value: 2000,
  priority: 1,
  status: 'draft',
  createdAt: '2026-01-10T09:00:00.000Z',
};

const DESTINATION = { type: 'wallet' as const, id: 'w1', name: 'Trip Fund' };

function renderModal(props: { destination?: typeof DESTINATION; rule?: LinkedRule | null }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SplitRuleFormModal onClose={vi.fn()} {...props} />
    </QueryClientProvider>,
  );
}

describe('SplitRuleFormModal', () => {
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
      if (target.endsWith('/split-rules') && init?.method === 'POST') {
        return jsonResponse({ data: RULE_SUMMARY });
      }
      if (target.includes('/activate')) {
        return jsonResponse({ data: { ...RULE_SUMMARY, status: 'active' } });
      }
      if (target.includes('/split-rules')) return jsonResponse({ data: [] });
      return jsonResponse({ data: [] });
    });
  });

  it('validates the allocation value', async () => {
    renderModal({ destination: DESTINATION });
    await userEvent.click(screen.getByRole('button', { name: 'Activate Split Rule' }));
    expect(
      await screen.findByText('Enter a percentage from 0.01 to 100 (max 2 decimals)'),
    ).toBeInTheDocument();
  });

  it('creates the rule for the destination and activates it', async () => {
    renderModal({ destination: DESTINATION });

    expect(screen.getByText('Trip Fund')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Percentage of salary'), '20');
    await userEvent.click(screen.getByRole('button', { name: 'Activate Split Rule' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/split-rules$/),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            name: 'Trip Fund',
            destinationType: 'wallet',
            destinationId: 'w1',
            kind: 'percent',
            value: 2000,
            priority: 1,
          }),
        }),
      ),
    );
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/split-rules/r1/activate'),
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });

  it('reconfigures an existing rule', async () => {
    renderModal({
      destination: DESTINATION,
      rule: {
        id: 'r1',
        name: 'Rent rule',
        priority: 2,
        method: 'percentage',
        value: 20,
        status: 'active',
        updatedAt: '2026-01-10T09:00:00.000Z',
      },
    });

    expect(screen.getByRole('dialog', { name: 'Reconfigure Split Rule' })).toBeInTheDocument();
    expect(screen.getByLabelText('Percentage of salary')).toHaveValue('20');
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/split-rules/r1'));
      expect(call).toBeDefined();
      const init = call?.[1] as RequestInit;
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(String(init.body))).toEqual({
        name: 'Rent rule',
        kind: 'percent',
        value: 2000,
        priority: 2,
      });
    });
  });

  it('picks a destination when opened without one', async () => {
    renderModal({});

    expect(screen.getByText('Move to Wallet')).toBeInTheDocument();
    expect(screen.getByLabelText('Select Wallet *')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: /Send to Beneficiary/ }));

    expect(screen.getByLabelText('Select Beneficiary *')).toBeInTheDocument();
  });
});
