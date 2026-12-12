import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AccountDetailsCard, HelpCard, ProfileSummaryCard, WalletsCard } from './ProfileSidebar';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('ProfileSidebar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.endsWith('/salary-account')) {
        return jsonResponse({
          data: {
            id: 'sa1',
            accountName: 'Ada Okafor',
            accountNumber: '1234567890',
            bankName: 'PaySplit MFB',
            status: 'active',
          },
        });
      }
      if (target.includes('/wallets')) return jsonResponse({ data: [] });
      if (target.includes('/split-rules')) return jsonResponse({ data: [] });
      return jsonResponse({ data: [] });
    });
  });

  it('shows the name, tier, account id and member since on the summary card', () => {
    renderWithClient(
      <ProfileSummaryCard
        fullName="Ada Okafor"
        initials="AO"
        tier="2"
        accountId="user-123"
        memberSince="2024-01-15T00:00:00.000Z"
      />,
    );

    expect(screen.getByText('Ada Okafor')).toBeInTheDocument();
    expect(screen.getByText('Tier 2')).toBeInTheDocument();
    expect(screen.getByText('user-123')).toBeInTheDocument();
    expect(screen.getByText('January 2024')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy account ID' })).toBeInTheDocument();
  });

  it('shows the salary account details once the account is active', async () => {
    renderWithClient(<AccountDetailsCard accessToken="access-1" />);

    expect(await screen.findByText('1234567890')).toBeInTheDocument();
    expect(screen.getByText('PaySplit MFB')).toBeInTheDocument();
    expect(screen.getByText('Ada Okafor')).toBeInTheDocument();
  });

  it('shows the empty wallet state', async () => {
    renderWithClient(<WalletsCard accessToken="access-1" />);

    expect(await screen.findByText(/No wallets yet/)).toBeInTheDocument();
  });

  it('renders the support card', () => {
    renderWithClient(<HelpCard />);

    expect(screen.getByText('Here to help')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Questions about your account? Our support team is available around the clock.',
      ),
    ).toBeInTheDocument();
  });
});
