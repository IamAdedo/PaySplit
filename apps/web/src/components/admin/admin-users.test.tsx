import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminUsers } from './admin-users';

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

const USERS = [
  {
    id: 'u1',
    email: 'ada@example.test',
    phone: '08011111111',
    status: 'active',
    kycStatus: 'verified',
    createdAt: '2026-01-02T10:00:00Z',
  },
  {
    id: 'u2',
    email: 'bode@example.test',
    phone: '08022222222',
    status: 'active',
    kycStatus: 'unverified',
    createdAt: '2026-01-03T10:00:00Z',
  },
];

function renderUsers() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminUsers />
    </QueryClientProvider>,
  );
}

describe('AdminUsers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) =>
      String(url).endsWith('/admin/users')
        ? jsonResponse({ data: USERS })
        : jsonResponse({ data: [] }),
    );
  });

  it('sends signed-out visitors to the admin login', () => {
    renderUsers();
    expect(mockRouter.replace).toHaveBeenCalledWith('/admin/login');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads the users and shows the directory counters', async () => {
    window.localStorage.setItem('paysplit.admin', 'admin-token');
    renderUsers();

    expect(await screen.findByText('ada@example.test')).toBeInTheDocument();
    expect(screen.getByText('bode@example.test')).toBeInTheDocument();
    expect(screen.getByText('Total Users')).toBeInTheDocument();
    expect(screen.getByText('Verified Users')).toBeInTheDocument();
    expect(screen.getByText('Pending Verification')).toBeInTheDocument();
  });

  it('filters by KYC state and by search term', async () => {
    window.localStorage.setItem('paysplit.admin', 'admin-token');
    renderUsers();
    await screen.findByText('ada@example.test');

    fireEvent.click(screen.getByRole('tab', { name: 'Unverified' }));
    expect(screen.queryByText('ada@example.test')).not.toBeInTheDocument();
    expect(screen.getByText('bode@example.test')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'All' }));
    fireEvent.change(screen.getByLabelText('Search All Employee'), { target: { value: 'ada' } });
    expect(screen.getByText('ada@example.test')).toBeInTheDocument();
    expect(screen.queryByText('bode@example.test')).not.toBeInTheDocument();
  });
});
