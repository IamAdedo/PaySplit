import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  CategoryPill,
  EmptyState,
  PageHeader,
  SegmentedControl,
  StatusBadge,
  TablePagination,
} from './controls';

describe('destinations controls', () => {
  it('renders the page header with breadcrumb links and the current page', () => {
    render(
      <PageHeader
        title="Destinations"
        crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Destinations' }]}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Destinations' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByText('Destinations', { selector: 'span' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('switches the selected segmented option', async () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        ariaLabel="Destination type"
        value="wallets"
        onChange={onChange}
        options={[
          { value: 'wallets', label: 'Wallets' },
          { value: 'beneficiaries', label: 'Beneficiary' },
        ]}
      />,
    );

    expect(screen.getByRole('tab', { name: 'Wallets' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'Beneficiary' }));
    expect(onChange).toHaveBeenCalledWith('beneficiaries');
  });

  it('reports the shown range and moves between pages', async () => {
    const onPageChange = vi.fn();
    render(
      <TablePagination
        page={2}
        totalPages={5}
        shown={10}
        total={48}
        noun="beneficiaries"
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByText('Showing 10 of 48 beneficiaries')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole('button', { name: '4' }));
    expect(onPageChange).toHaveBeenCalledWith(4);
    expect(screen.getByRole('button', { name: '2' })).toHaveAttribute('aria-current', 'page');
  });

  it('hides the page buttons when there is a single page', () => {
    render(<TablePagination page={1} totalPages={1} shown={3} total={3} onPageChange={vi.fn()} />);
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('styles status badges by status and labels category pills', () => {
    render(
      <>
        <StatusBadge status="SUCCESS" />
        <StatusBadge status="paused" />
        <CategoryPill>Rent</CategoryPill>
      </>,
    );

    expect(screen.getByText('success')).toBeInTheDocument();
    expect(screen.getByText('paused')).toBeInTheDocument();
    expect(screen.getByText('Rent')).toBeInTheDocument();
  });

  it('renders an empty state with an action', async () => {
    const onRetry = vi.fn();
    render(
      <EmptyState
        title="No wallets yet"
        description="Create a wallet to get started."
        action={<button onClick={onRetry}>Retry</button>}
      />,
    );

    expect(screen.getByText('No wallets yet')).toBeInTheDocument();
    expect(screen.getByText('Create a wallet to get started.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
