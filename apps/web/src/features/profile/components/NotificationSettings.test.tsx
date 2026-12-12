import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationSettings } from './NotificationSettings';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function renderSettings(initial: Record<string, boolean>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NotificationSettings accessToken="access-1" initial={initial} />
    </QueryClientProvider>,
  );
}

describe('NotificationSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { phone: null, expectedSalaryDay: null, notifications: {} } }),
    );
  });

  it('reflects the saved preferences', () => {
    renderSettings({ email: true, inApp: false });

    expect(screen.getByRole('switch', { name: 'Email notifications' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('switch', { name: 'In-app notifications' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('saves only the preference that changed', async () => {
    renderSettings({ email: true, inApp: false });

    await userEvent.click(screen.getByRole('switch', { name: 'In-app notifications' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/settings$/),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ notifications: { inApp: true } }),
        }),
      ),
    );
  });
});
