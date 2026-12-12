import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WalletStep } from './WalletStep';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const WALLET = {
  id: 'w1',
  name: 'School fees',
  category: 'savings',
  targetKobo: null,
  description: null,
  balanceKobo: 0,
  targetProgressBps: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderStep(props: { onBack?: () => void; onNext?: (wallet?: unknown) => void } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onBack = props.onBack ?? vi.fn();
  const onNext = props.onNext ?? vi.fn();
  render(
    <QueryClientProvider client={client}>
      <WalletStep accessToken="access-1" onBack={onBack} onNext={onNext} />
    </QueryClientProvider>,
  );
  return { onBack, onNext };
}

describe('WalletStep', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('requires a wallet name when the user has no wallet yet', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }));
    renderStep();

    fireEvent.submit((await screen.findByRole('button', { name: 'Next' })).closest('form')!);

    expect(await screen.findByText('Wallet name is required')).toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([, init]) => init?.method !== 'POST')).toBe(true);
  });

  it('creates the wallet with the chosen category and target, then moves on', async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/wallets') && init?.method === 'POST') {
        return jsonResponse({ data: { ...WALLET, targetKobo: 15000000 } });
      }
      return jsonResponse({ data: [] });
    });
    const { onNext } = renderStep();

    fireEvent.change(await screen.findByLabelText('Wallet Name *'), {
      target: { value: 'School fees' },
    });
    fireEvent.change(screen.getByLabelText('Budget Target Amount (₦)'), {
      target: { value: '150000' },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Next' }).closest('form')!);

    await waitFor(() => expect(onNext).toHaveBeenCalledWith(expect.objectContaining({ id: 'w1' })));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(post?.[0]).toContain('/wallets');
    expect(JSON.parse(String(post?.[1].body))).toEqual({
      name: 'School fees',
      category: 'savings',
      targetKobo: 15000000,
    });
  });

  it('moves on without creating a duplicate when wallets already exist', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [WALLET] }));
    const { onNext } = renderStep();

    expect(await screen.findByText(/You already have 1 wallet/)).toBeInTheDocument();
    fireEvent.submit(screen.getByRole('button', { name: 'Next' }).closest('form')!);

    await waitFor(() => expect(onNext).toHaveBeenCalledWith());
    expect(fetchMock.mock.calls.every(([, init]) => init?.method !== 'POST')).toBe(true);
  });

  it('goes back without submitting', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }));
    const { onBack } = renderStep();

    fireEvent.click(await screen.findByRole('button', { name: 'Go Back' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
