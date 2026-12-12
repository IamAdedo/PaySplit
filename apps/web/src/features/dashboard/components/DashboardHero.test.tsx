import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DashboardHero } from './DashboardHero';

// A stable router object: a fresh one per render can retrigger effects.
const mockRouter = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => mockRouter }));

describe('DashboardHero', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('greets the user, shows the fallback message and creates a wallet', () => {
    const onCreateWallet = vi.fn();
    render(
      <DashboardHero
        firstName="Sola"
        fallbackMessage="Welcome to Paysplit"
        notifications={[]}
        onCreateWallet={onCreateWallet}
        onExport={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: /, Sola!/ })).toBeInTheDocument();
    expect(screen.getAllByText('Welcome to Paysplit').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Create Wallet' }));
    expect(onCreateWallet).toHaveBeenCalledTimes(1);
  });

  it('routes to the notification target from the View action', () => {
    render(
      <DashboardHero
        firstName="Sola"
        fallbackMessage=""
        notifications={[{ id: 'n1', text: 'Wallet funded', href: '/transactions' }]}
        onCreateWallet={vi.fn()}
        onExport={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /View/ }));

    expect(mockRouter.push).toHaveBeenCalledWith('/transactions');
  });
});
