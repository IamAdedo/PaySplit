import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { VerifyEmailPage } from './verify-email-page';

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
      <VerifyEmailPage />
    </QueryClientProvider>,
  );
}

function typeCode(code: string) {
  for (let index = 0; index < code.length; index += 1) {
    fireEvent.change(screen.getByLabelText(`Verification code digit ${index + 1}`), {
      target: { value: code[index] },
    });
  }
}

function submit() {
  fireEvent.submit(screen.getByRole('button', { name: 'Verify email' }).closest('form')!);
}

describe('VerifyEmailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('points back to signup when there is no pending signup', () => {
    renderPage();
    expect(screen.getByText('No pending email verification')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to Sign up' })).toBeInTheDocument();
  });

  it('shows the email the code was sent to and points at the spam folder', () => {
    tokenStorage.setPendingSignup({ email: 'sola@example.test', firstName: 'Sola' });
    renderPage();
    expect(screen.getByText('sola@example.test')).toBeInTheDocument();
    expect(screen.getByText(/check your spam or junk folder/i)).toBeInTheDocument();
  });

  it('asks for all six digits', async () => {
    tokenStorage.setPendingSignup({ email: 'sola@example.test' });
    renderPage();
    typeCode('123');
    submit();
    expect(
      await screen.findByText('Please enter all 6 digits of your verification code.'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('verifies the code, stores the setup token and continues', async () => {
    tokenStorage.setPendingSignup({ email: 'sola@example.test', firstName: 'Sola' });
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { setupToken: 'setup-1', expiresInSeconds: 900 } }),
    );
    renderPage();

    typeCode('123456');
    submit();

    await waitFor(() => expect(push).toHaveBeenCalledWith('/set-password'));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/auth/verify-otp');
    expect(JSON.parse(String(init.body))).toEqual({ email: 'sola@example.test', code: '123456' });
    expect(tokenStorage.getSetupToken()).toBe('setup-1');
  });

  it('resends the code and starts the cooldown', async () => {
    tokenStorage.setPendingSignup({ email: 'sola@example.test' });
    fetchMock.mockResolvedValue(jsonResponse({ data: { expiresAt: 'soon' } }));
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Click to resend.' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/auth/resend-otp');
    expect(JSON.parse(String(init.body))).toEqual({ email: 'sola@example.test' });
    expect(
      await screen.findByText('A new verification code has been sent to your email.'),
    ).toBeInTheDocument();
  });
});
