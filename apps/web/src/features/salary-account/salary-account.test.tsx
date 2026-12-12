import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AccountDetailsDialog } from './components/AccountDetailsDialog';
import { SimulateCreditForm } from './components/SimulateCreditForm';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const ME = {
  data: {
    id: 'u1',
    email: 'sola@example.test',
    firstName: 'Sola',
    lastName: 'Adeyemi',
    phone: null,
    status: 'active',
    kycStatus: 'verified',
    legalName: 'Sola Adeyemi',
  },
};

const SALARY_ACCOUNT = {
  data: {
    id: 'sa1',
    accountName: 'SOLA ADEYEMI',
    accountNumber: '0123456789',
    bankName: 'Wema Bank',
    status: 'active',
  },
};

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function mockMeAndAccount(accountResponse: () => Response) {
  fetchMock.mockImplementation(async (url: string) => {
    const target = String(url);
    if (target.endsWith('/me')) return jsonResponse(ME);
    if (target.endsWith('/salary-account')) return accountResponse();
    return jsonResponse({ data: {} });
  });
}

describe('AccountDetailsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows the salary account number, name and bank when active', async () => {
    mockMeAndAccount(() => jsonResponse(SALARY_ACCOUNT));
    renderWithQuery(
      <AccountDetailsDialog accessToken="access-1" onClose={vi.fn()} onLogOut={vi.fn()} />,
    );

    expect(await screen.findByText('0123456789')).toBeInTheDocument();
    expect(screen.getByText('SOLA ADEYEMI')).toBeInTheDocument();
    expect(screen.getByText('Wema Bank')).toBeInTheDocument();
    expect(screen.getByText('Sola Adeyemi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy account details' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Simulate salary credit (test only)' }),
    ).toBeInTheDocument();
  });

  it('explains that the account is not issued yet and links to KYC on 404', async () => {
    mockMeAndAccount(() => jsonResponse({ message: 'salary account not provisioned' }, 404));
    renderWithQuery(
      <AccountDetailsDialog accessToken="access-1" onClose={vi.fn()} onLogOut={vi.fn()} />,
    );

    expect(
      await screen.findByText(
        'Your dedicated salary account number is issued once your identity is verified.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Complete KYC' })).toHaveAttribute('href', '/kyc');
  });

  it('closes and logs out through the footer actions', async () => {
    mockMeAndAccount(() => jsonResponse(SALARY_ACCOUNT));
    const onClose = vi.fn();
    const onLogOut = vi.fn();
    renderWithQuery(
      <AccountDetailsDialog accessToken="access-1" onClose={onClose} onLogOut={onLogOut} />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Log Out' }));
    expect(onLogOut).toHaveBeenCalledTimes(1);
  });
});

describe('SimulateCreditForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('validates the amount before sending', async () => {
    renderWithQuery(<SimulateCreditForm accessToken="access-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Simulate salary credit (test only)' }));
    fireEvent.submit(
      screen.getByRole('button', { name: 'Credit salary account' }).closest('form')!,
    );

    expect(await screen.findByText('Enter an amount greater than ₦0')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('runs a split cycle with the entered amount (our closest supported flow)', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { cycleId: 'c1', created: true } }));
    renderWithQuery(<SimulateCreditForm accessToken="access-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Simulate salary credit (test only)' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '50000' } });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Credit salary account' }).closest('form')!,
    );

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('split run started'));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/cycles/run-now');
    expect(JSON.parse(String(init.body))).toEqual({ incomeKobo: 5000000 });
  });
});
