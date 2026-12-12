import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NotificationStack } from './NotificationStack';

describe('NotificationStack', () => {
  it('renders a single slide without dots', () => {
    render(<NotificationStack slides={[{ id: 'welcome', text: 'Welcome to Paysplit' }]} />);

    expect(screen.getAllByText('Welcome to Paysplit').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Show notification/ })).not.toBeInTheDocument();
  });

  it('runs the front slide action from the View button', () => {
    const onView = vi.fn();
    render(<NotificationStack slides={[{ id: 'n1', text: 'Salary received', onView }]} />);

    fireEvent.click(within(screen.getByRole('article')).getByRole('button', { name: /View/ }));

    expect(onView).toHaveBeenCalledTimes(1);
  });
});
