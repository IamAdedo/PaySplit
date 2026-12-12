import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider } from '@/components/theme/theme-context';
import { tokenStorage } from '@/lib/api';

import { ProfilePage } from './ProfilePage';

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

const ME = {
  id: 'u1',
  email: 'ada@example.test',
  firstName: 'Ada',
  lastName: 'Okafor',
  phone: '+2348031234567',
  status: 'active',
  kycStatus: 'approved',
  legalName: 'Ada Okafor',
};

const SETTINGS = {
  profile: {
    id: 'u1',
    email: 'ada@example.test',
    phone: '+2348031234567',
    legalName: 'Ada Okafor',
    kycStatus: 'approved',
  },
  expectedSalaryDay: 25,
  notifications: { email: true, inApp: false },
  salaryAccount: { status: 'active', accountName: 'Ada Okafor', bankName: 'PaySplit MFB' },
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <ProfilePage />
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('ProfilePage', () => {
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
      if (target.endsWith('/me')) return jsonResponse({ data: ME });
      if (target.endsWith('/settings')) return jsonResponse({ data: SETTINGS });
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
      return jsonResponse({ data: [] });
    });
  });

  it('renders the profile summary and the settings sections', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Profile & Setting' })).toBeInTheDocument();
    expect((await screen.findAllByText('Ada Okafor')).length).toBeGreaterThan(0);
    expect(await screen.findByDisplayValue('ada@example.test')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Personal details' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    expect(await screen.findByText('1234567890')).toBeInTheDocument();
  });
});
