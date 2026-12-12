import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminShell } from './admin-shell';

const pathname = vi.hoisted(() => ({ current: '/admin/users' }));

vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

describe('AdminShell', () => {
  beforeEach(() => {
    pathname.current = '/admin/users';
  });

  it('renders the admin navigation and marks the current section', () => {
    render(
      <AdminShell>
        <p>page body</p>
      </AdminShell>,
    );

    expect(screen.getAllByRole('link', { name: 'Users' })[0]).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getAllByRole('link', { name: 'Overview' })[0]).not.toHaveAttribute(
      'aria-current',
    );
    expect(screen.getAllByRole('link', { name: 'Payouts' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Admin' })[0]).toHaveAttribute(
      'href',
      '/admin/settings',
    );
    expect(screen.getByText('page body')).toBeInTheDocument();
  });

  it('marks Overview only on the exact admin home', () => {
    pathname.current = '/admin';
    render(
      <AdminShell>
        <p>home</p>
      </AdminShell>,
    );

    expect(screen.getAllByRole('link', { name: 'Overview' })[0]).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getAllByRole('link', { name: 'Users' })[0]).not.toHaveAttribute('aria-current');
  });
});
