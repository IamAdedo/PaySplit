import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { ExportStatementButton } from './ExportStatementButton';

const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => mockRouter }));

function textResponse(body: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  } as Response;
}

function renderButton() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ExportStatementButton filters={{ type: 'wallet' }} />
    </QueryClientProvider>,
  );
}

describe('ExportStatementButton', () => {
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
    fetchMock.mockImplementation(async () => textResponse('id,type\nt1,salary_received'));
    URL.createObjectURL = vi.fn(() => 'blob:paysplit');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  it('downloads the CSV statement with the current filters', async () => {
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: /Export Statement CSV/ }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/transactions/export.csv?type=wallet_allocation'),
        expect.anything(),
      ),
    );
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });

  it('shows the rate-limit message', async () => {
    fetchMock.mockImplementation(async () =>
      textResponse(JSON.stringify({ message: 'Too many requests' }), 429),
    );
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: /Export Statement CSV/ }));

    expect(
      await screen.findByText('You can export 5 statements a minute. Try again shortly.'),
    ).toBeInTheDocument();
  });
});
