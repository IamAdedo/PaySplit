import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminSettings } from './admin-settings';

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

function renderSettings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminSettings />
    </QueryClientProvider>,
  );
}

describe('AdminSettings', () => {
  let killSwitchEnabled: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    killSwitchEnabled = false;
    window.localStorage.clear();
    window.localStorage.setItem('paysplit.admin', 'admin-token');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/admin/kill-switch')) {
        if (init?.method === 'POST') {
          killSwitchEnabled = Boolean(
            (JSON.parse(String(init.body)) as { enabled: boolean }).enabled,
          );
          return jsonResponse({ data: { enabled: killSwitchEnabled, pausedCycles: 2 } });
        }
        return jsonResponse({ data: { enabled: killSwitchEnabled } });
      }
      return jsonResponse({ data: [] });
    });
  });

  it('toggles the global kill switch', async () => {
    renderSettings();

    const toggle = await screen.findByRole('switch', { name: 'Global kill switch' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/admin/kill-switch') &&
          (init as RequestInit | undefined)?.method === 'POST',
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({ enabled: true });
    });
    expect(await screen.findByText('Kill switch enabled (2 cycles paused)')).toBeInTheDocument();
  });

  it('signs out and returns to the admin login', () => {
    renderSettings();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(window.localStorage.getItem('paysplit.admin')).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledWith('/admin/login');
  });
});
