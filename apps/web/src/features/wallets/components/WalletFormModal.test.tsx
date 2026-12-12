import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { WalletFormModal } from './WalletFormModal';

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

function renderModal(props: Partial<Parameters<typeof WalletFormModal>[0]> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WalletFormModal onClose={vi.fn()} {...props} />
    </QueryClientProvider>,
  );
}

describe('WalletFormModal', () => {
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
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          id: 'w1',
          name: 'Rent',
          category: 'rent',
          targetKobo: 5_000_000,
          description: null,
          balanceKobo: 0,
          targetProgressBps: null,
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      }),
    );
  });

  it('validates the wallet name and target', async () => {
    renderModal();

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Wallet name is required')).toBeInTheDocument();
    expect(
      await screen.findByText('Enter a target or tick "No Targeted Amount"'),
    ).toBeInTheDocument();
  });

  it('creates a wallet with the entered target', async () => {
    const onCreated = vi.fn();
    renderModal({ onCreated });

    await userEvent.type(screen.getByLabelText('Wallet Name *'), 'Rent');
    await userEvent.type(screen.getByLabelText('Budget Target Amount (₦)'), '50000');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/wallets'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'Rent', category: 'savings', targetKobo: 5_000_000 }),
        }),
      ),
    );
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
  });

  it('creates an open-ended wallet when "No Targeted Amount" is ticked', async () => {
    renderModal();

    await userEvent.type(screen.getByLabelText('Wallet Name *'), 'Buffer');
    await userEvent.click(screen.getByLabelText('No Targeted Amount'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/wallets'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'Buffer', category: 'savings' }),
        }),
      ),
    );
  });

  it('shows the server error when creation fails', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'wallet name already used' }, 400));
    renderModal();

    await userEvent.type(screen.getByLabelText('Wallet Name *'), 'Rent');
    await userEvent.type(screen.getByLabelText('Budget Target Amount (₦)'), '1000');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('wallet name already used');
  });
});
