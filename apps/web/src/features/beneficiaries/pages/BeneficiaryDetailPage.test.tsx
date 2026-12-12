import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { BeneficiaryDetailPage } from './BeneficiaryDetailPage';

const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const mockParams = vi.hoisted(() => ({ id: 'b1' }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  useParams: () => mockParams,
}));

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

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BeneficiaryDetailPage />
    </QueryClientProvider>,
  );
}

describe('BeneficiaryDetailPage', () => {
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
      if (target.includes('/beneficiaries/b1')) return jsonResponse({ data: BENEFICIARY });
      if (target.includes('/beneficiaries')) return jsonResponse({ data: [BENEFICIARY] });
      if (target.includes('/banks'))
        return jsonResponse({ data: [{ code: '058', name: 'Guaranty Trust Bank' }] });
      return jsonResponse({ data: [] });
    });
  });

  it('renders the account details, linked rule and transfer history', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'ADAEZE OKAFOR' })).toBeInTheDocument();
    expect(screen.getAllByText('****6789').length).toBeGreaterThan(0);
    expect(screen.getByText('Monthly support')).toBeInTheDocument();
    expect(screen.getByText('No split rule yet')).toBeInTheDocument();
    expect(await screen.findByText('No transfers yet')).toBeInTheDocument();
  });

  it('shows a not-found state for a missing beneficiary', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [], nextCursor: null } });
      }
      if (target.includes('/split-rules')) return jsonResponse({ data: [] });
      if (target.includes('/banks')) return jsonResponse({ data: [] });
      return jsonResponse({ message: 'beneficiary not found' }, 404);
    });
    renderPage();

    expect(await screen.findByText('Beneficiary not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Beneficiaries' })).toHaveAttribute(
      'href',
      '/beneficiaries',
    );
  });
});
