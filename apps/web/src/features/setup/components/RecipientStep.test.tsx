import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RecipientStep } from './RecipientStep';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const BENEFICIARY = {
  id: 'b1',
  name: 'ADA LOVELACE',
  category: 'family',
  bankCode: '058',
  accountName: 'ADA LOVELACE',
  maskedAccountNumber: '****6789',
  narration: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderStep(props: { onBack?: () => void; onNext?: (beneficiary?: unknown) => void } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onBack = props.onBack ?? vi.fn();
  const onNext = props.onNext ?? vi.fn();
  render(
    <QueryClientProvider client={client}>
      <RecipientStep accessToken="access-1" onBack={onBack} onNext={onNext} />
    </QueryClientProvider>,
  );
  return { onBack, onNext };
}

describe('RecipientStep', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('requires a bank when the user has no recipient yet', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/banks')) {
        return jsonResponse({ data: [{ code: '058', name: 'GTBank' }] });
      }
      return jsonResponse({ data: [] });
    });
    renderStep();

    fireEvent.submit(
      (await screen.findByRole('button', { name: 'Create Split Rule' })).closest('form')!,
    );

    expect(await screen.findByText('Choose a bank')).toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([, init]) => init?.method !== 'POST')).toBe(true);
  });

  it('resolves the account holder, then creates the beneficiary', async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith('/banks')) {
        return jsonResponse({ data: [{ code: '058', name: 'GTBank' }] });
      }
      if (target.endsWith('/bank-links') && init?.method === 'POST') {
        return jsonResponse({
          data: { id: 'bl1', accountName: 'ADA LOVELACE', requiresConfirmation: true },
        });
      }
      if (target.endsWith('/beneficiaries') && init?.method === 'POST') {
        return jsonResponse({ data: BENEFICIARY });
      }
      return jsonResponse({ data: [] });
    });
    const { onNext } = renderStep();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('combobox', { name: 'Bank Name *' }));
    await user.click(screen.getByRole('option', { name: 'GTBank' }));
    fireEvent.change(screen.getByLabelText('Account Number (10 Digits)'), {
      target: { value: '0123456789' },
    });

    expect(await screen.findByTestId('resolved-account-name')).toHaveTextContent('ADA LOVELACE');

    fireEvent.submit(screen.getByRole('button', { name: 'Create Split Rule' }).closest('form')!);

    await waitFor(() => expect(onNext).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' })));
    const post = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith('/beneficiaries') && init?.method === 'POST',
    );
    expect(JSON.parse(String(post?.[1].body))).toEqual({
      name: 'ADA LOVELACE',
      category: 'family',
      bankCode: '058',
      accountNumber: '0123456789',
    });
  });

  it('moves on without creating a duplicate when recipients already exist', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/banks')) return jsonResponse({ data: [] });
      return jsonResponse({ data: [BENEFICIARY] });
    });
    const { onNext } = renderStep();

    expect(await screen.findByText(/You already have 1 recipient/)).toBeInTheDocument();
    fireEvent.submit(screen.getByRole('button', { name: 'Create Split Rule' }).closest('form')!);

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
