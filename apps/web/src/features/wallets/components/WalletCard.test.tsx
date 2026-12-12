import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { WalletView } from '../wallets.types';

import { WalletCard } from './WalletCard';

const WALLET: WalletView = {
  id: 'w1',
  name: 'Trip Fund',
  category: 'travel',
  categoryName: 'Travel',
  accentColor: 'pink',
  targetAmount: 150_000_000,
  balance: 45_000_000,
  progressPercent: 30,
  createdAt: '2026-01-02T00:00:00.000Z',
  linkedRule: null,
};

describe('WalletCard', () => {
  it('renders the wallet summary and links to its detail page', () => {
    render(<WalletCard wallet={WALLET} />);

    expect(screen.getByRole('heading', { name: 'Trip Fund' })).toBeInTheDocument();
    expect(screen.getByText('Travel')).toBeInTheDocument();
    expect(screen.getByText('₦450,000')).toBeInTheDocument();
    expect(screen.getByText('Target: ₦1,500,000')).toBeInTheDocument();
    expect(screen.getByText('30%')).toBeInTheDocument();
    expect(screen.getByText(/Created:/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View wallet/ })).toHaveAttribute('href', '/wallet/w1');
  });

  it('explains a wallet without a target', () => {
    render(<WalletCard wallet={{ ...WALLET, targetAmount: null, progressPercent: null }} />);
    expect(screen.getByText(/No target set/)).toBeInTheDocument();
  });
});
