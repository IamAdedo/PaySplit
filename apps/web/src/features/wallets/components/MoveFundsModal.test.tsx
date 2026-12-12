import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import type { WalletView } from '../wallets.types';

import { MoveFundsModal } from './MoveFundsModal';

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

const WALLET: WalletView = {
  id: 'w1',
  name: 'Trip Fund',
  category: 'travel',
  categoryName: 'Travel',
  accentColor: 'pink',
  targetAmount: null,
  balance: 10_000_000,
  progressPercent: null,
  linkedRule: null,
};

function renderModal(wallet: WalletView = WALLET) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MoveFundsModal wallet={wallet} onClose={vi.fn()} />
    </QueryClientProvider>,
  );
}

describe('MoveFundsModal', () => {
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
        data: { id: 'm1', reference: 'wmv_1', amountKobo: 5_000_000, status: 'pending' },
      }),
    );
  });

  it('requires an amount', async () => {
    renderModal();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Enter the amount to move')).toBeInTheDocument();
  });

  it('refuses to move more than the wallet balance', async () => {
    renderModal();
    await userEvent.type(screen.getByLabelText('Amount (₦)'), '200000');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('You can move up to ₦100,000')).toBeInTheDocument();
  });

  it('confirms the move before submitting', async () => {
    renderModal();
    await userEvent.type(screen.getByLabelText('Amount (₦)'), '50000');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('Confirm Move')).toBeInTheDocument();
    expect(screen.getByText('Trip Fund wallet')).toBeInTheDocument();
    expect(screen.getByText('Your salary account')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Move ₦50,000' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/wallets/w1/move-to-salary'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ amountKobo: 5_000_000 }),
        }),
      ),
    );
    expect(await screen.findByText('Money moved')).toBeInTheDocument();
  });
});
