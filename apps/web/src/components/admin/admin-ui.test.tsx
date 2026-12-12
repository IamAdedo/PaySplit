import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AdminTitle, formatDate, KycText, Panel, Pill, StatCard, StatusPill } from './admin-ui';

describe('admin-ui', () => {
  it('renders the page title and breadcrumbs', () => {
    render(
      <AdminTitle
        title="Users"
        crumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Manage Users' }]}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Users' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/admin');
    expect(screen.getByText('Manage Users')).toBeInTheDocument();
  });

  it('renders a stat card as a link with its value and caption', () => {
    render(
      <StatCard label="Total Users" value={12} sub="Enrolled employees" href="/admin/users" />,
    );

    expect(screen.getByRole('link')).toHaveAttribute('href', '/admin/users');
    expect(screen.getByText('Total Users')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Enrolled employees')).toBeInTheDocument();
  });

  it('searches from the panel header and renders its footer', () => {
    const onSearch = vi.fn();
    render(
      <Panel title="All users" search="" onSearch={onSearch} footer={<span>1 user</span>}>
        <p>rows</p>
      </Panel>,
    );

    fireEvent.change(screen.getByLabelText('Search All users'), { target: { value: 'ada' } });
    expect(onSearch).toHaveBeenCalledWith('ada');
    expect(screen.getByText('1 user')).toBeInTheDocument();
  });

  it('maps statuses and KYC states to readable labels', () => {
    render(
      <>
        <StatusPill status="failed_retryable" />
        <StatusPill status="success" />
        <KycText status="in_review" />
        <Pill tone="warn">Paused</Pill>
      </>,
    );

    expect(screen.getByText('Failed retryable')).toBeInTheDocument();
    expect(screen.getByText('Success')).toBeInTheDocument();
    expect(screen.getByText('Pending review')).toBeInTheDocument();
    expect(screen.getByText('Paused')).toBeInTheDocument();
  });

  it('formats dates in the product timezone with and without a time', () => {
    const value = '2026-02-03T10:30:00Z';

    expect(formatDate(value)).toBe('03 Feb 2026');
    expect(formatDate(value, true)).toBe('03 Feb 2026, 11:30');
  });
});
