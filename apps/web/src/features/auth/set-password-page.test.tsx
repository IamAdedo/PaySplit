import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { SetPasswordPage } from './set-password-page';

const replace = vi.fn();
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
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
      <SetPasswordPage />
    </QueryClientProvider>,
  );
}

function submit() {
  fireEvent.submit(screen.getByRole('button', { name: 'Confirm' }).closest('form')!);
}

describe('SetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('points back to signup when the setup session is missing', () => {
    renderPage();
    expect(screen.getByText('Setup session expired')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start over' })).toBeInTheDocument();
  });

  it('rejects passwords that do not match', async () => {
    tokenStorage.setSetupToken('setup-1');
    renderPage();

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Correct-horse-battery1!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'Different-horse-battery1!' },
    });
    submit();

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('exchanges the setup token for a session and continues to welcome', async () => {
    tokenStorage.setSetupToken('setup-1');
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          user: { id: 'u1', email: 'sola@example.test' },
          tokens: { accessToken: 'access-1', refreshToken: 'refresh-1' },
        },
      }),
    );
    renderPage();

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Correct-horse-battery1!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'Correct-horse-battery1!' },
    });
    submit();

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/welcome'));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/auth/set-password');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer setup-1');
    expect(JSON.parse(String(init.body))).toEqual({ password: 'Correct-horse-battery1!' });
    expect(tokenStorage.get()?.accessToken).toBe('access-1');
    expect(tokenStorage.getSetupToken()).toBeNull();
  });
});
