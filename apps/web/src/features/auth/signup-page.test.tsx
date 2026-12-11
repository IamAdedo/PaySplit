import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { SignupPage } from './signup-page';

const push = vi.fn();
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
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
      <SignupPage />
    </QueryClientProvider>,
  );
}

describe('SignupPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('renders the reference signup fields', () => {
    renderPage();
    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Last Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
  });

  it('validates the names before submitting', async () => {
    renderPage();
    fireEvent.submit(screen.getByRole('button', { name: 'Confirm' }).closest('form')!);
    expect(await screen.findByText('First name is required')).toBeInTheDocument();
    expect(screen.getByText('Last name is required')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits the name and email, then continues to email verification', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { userId: 'u1', otpExpiresAt: 'soon' } }));
    renderPage();

    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Sola' } });
    fireEvent.change(screen.getByLabelText('Last Name'), { target: { value: 'Adeyemi' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sola@example.test' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Confirm' }).closest('form')!);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/verify-email'));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/auth/signup');
    expect(JSON.parse(String(init.body))).toEqual({
      firstName: 'Sola',
      lastName: 'Adeyemi',
      email: 'sola@example.test',
    });
    expect(tokenStorage.getPendingSignup()).toEqual({
      email: 'sola@example.test',
      firstName: 'Sola',
    });
  });
});
