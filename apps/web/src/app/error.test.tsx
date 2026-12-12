import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import ErrorPage from './error';

describe('ErrorPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders the unexpected-error copy and retries the segment', async () => {
    const retry = vi.fn();
    render(<ErrorPage error={new Error('boom')} retry={retry} />);

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByText(/Your money and data are safe/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reload page' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('shows the stale-build message when a lazy chunk failed to load', () => {
    render(
      <ErrorPage
        error={new Error('Failed to fetch dynamically imported module')}
        retry={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'A new version is available' })).toBeInTheDocument();
    expect(screen.getByText(/PaySplit was updated while you had it open/)).toBeInTheDocument();
  });

  it('links back to the dashboard when signed in', () => {
    tokenStorage.set({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });

    render(<ErrorPage error={new Error('boom')} retry={vi.fn()} />);

    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('links to the homepage when signed out', () => {
    render(<ErrorPage error={new Error('boom')} retry={vi.fn()} />);

    expect(screen.getByRole('link', { name: 'Go to homepage' })).toHaveAttribute('href', '/');
  });
});
