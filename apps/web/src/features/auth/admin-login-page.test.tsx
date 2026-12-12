import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { adminTokenStorage } from '@/lib/api';

import { AdminLoginPage } from './admin-login-page';

const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
}));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminLoginPage />
    </QueryClientProvider>,
  );
}

function fill(values: { email?: string; password?: string; totp?: string }) {
  if (values.email !== undefined) {
    fireEvent.change(screen.getByLabelText('Admin Email'), { target: { value: values.email } });
  }
  if (values.password !== undefined) {
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: values.password } });
  }
  if (values.totp !== undefined) {
    fireEvent.change(screen.getByLabelText('Authenticator Code'), {
      target: { value: values.totp },
    });
  }
}

function submit() {
  fireEvent.submit(screen.getByRole('button', { name: 'Sign in to Admin' }).closest('form')!);
}

describe('AdminLoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('renders the reference admin sign-in fields', () => {
    renderPage();
    expect(screen.getByText('Admin Portal')).toBeInTheDocument();
    expect(screen.getByLabelText('Admin Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Authenticator Code')).toBeInTheDocument();
  });

  it('validates the email, password and authenticator code', async () => {
    renderPage();
    fill({ email: 'not-an-email', totp: '12' });
    submit();

    expect(await screen.findByText('Please enter a valid admin email')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByText('Enter the 6-digit authenticator code')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stores the admin token and opens the console', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { accessToken: 'admin-token', role: 'admin', expiresInSeconds: 900 } }),
    );
    renderPage();

    fill({ email: 'admin@paysplit.com', password: 'correct-horse-battery', totp: '123456' });
    submit();

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/admin'));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/admin/auth/login');
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'admin@paysplit.com',
      password: 'correct-horse-battery',
      totp: '123456',
    });
    expect(adminTokenStorage.get()).toBe('admin-token');
  });
});
