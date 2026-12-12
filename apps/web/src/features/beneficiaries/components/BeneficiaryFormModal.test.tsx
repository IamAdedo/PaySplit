import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { BeneficiaryFormModal } from './BeneficiaryFormModal';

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

function renderModal() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BeneficiaryFormModal onClose={vi.fn()} />
    </QueryClientProvider>,
  );
}

describe('BeneficiaryFormModal', () => {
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
      if (target.includes('/banks')) {
        return jsonResponse({ data: [{ code: '058', name: 'Guaranty Trust Bank' }] });
      }
      return jsonResponse({
        data: {
          id: 'b1',
          name: 'Mum',
          category: 'family',
          bankCode: '058',
          accountName: 'ADAEZE OKAFOR',
          maskedAccountNumber: '****6789',
          narration: null,
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      });
    });
  });

  it('validates the required fields', async () => {
    renderModal();

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Beneficiary name is required')).toBeInTheDocument();
    expect(await screen.findByText('Choose a bank')).toBeInTheDocument();
    expect(await screen.findByText('Enter the 10-digit account number')).toBeInTheDocument();
  });

  it('submits the beneficiary to the API', async () => {
    const onCreated = vi.fn();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <BeneficiaryFormModal onClose={vi.fn()} onCreated={onCreated} />
      </QueryClientProvider>,
    );

    await userEvent.type(screen.getByLabelText('Beneficiary Name *'), 'Mum');
    await userEvent.click(screen.getByRole('combobox', { name: 'Bank Name *' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Guaranty Trust Bank' }));
    await userEvent.type(screen.getByLabelText('Account Number (10 Digits)'), '0123456789');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/beneficiaries$/),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            name: 'Mum',
            category: 'family',
            bankCode: '058',
            accountNumber: '0123456789',
          }),
        }),
      ),
    );
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
  });

  it('explains a duplicate account', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/banks')) {
        return jsonResponse({ data: [{ code: '058', name: 'Guaranty Trust Bank' }] });
      }
      return jsonResponse({ message: 'beneficiary already exists' }, 409);
    });
    renderModal();

    await userEvent.type(screen.getByLabelText('Beneficiary Name *'), 'Mum');
    await userEvent.click(screen.getByRole('combobox', { name: 'Bank Name *' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Guaranty Trust Bank' }));
    await userEvent.type(screen.getByLabelText('Account Number (10 Digits)'), '0123456789');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('beneficiary already exists');
  });
});
