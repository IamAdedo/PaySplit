import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { LinkedRule } from '@/features/split-rules/split-rule.types';

import { LinkedRuleCard, StatCard } from './DetailBlocks';

const RULE: LinkedRule = {
  id: 'r1',
  name: 'Rent rule',
  priority: 1,
  method: 'percentage',
  value: 20,
  status: 'active',
  updatedAt: '2026-01-10T09:00:00.000Z',
};

describe('StatCard', () => {
  it('renders the label, value and caption, and acts as a button when clickable', async () => {
    const onClick = vi.fn();
    render(
      <StatCard
        label="Available Balance"
        value="₦220,000"
        caption="Available in wallet"
        onClick={onClick}
      />,
    );

    expect(screen.getByText('Available Balance')).toBeInTheDocument();
    expect(screen.getByText('₦220,000')).toBeInTheDocument();
    expect(screen.getByText('Available in wallet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Available Balance/ }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('renders children inside a static card', () => {
    render(
      <StatCard label="Goal Progress Target">
        <p>No target set.</p>
      </StatCard>,
    );
    expect(screen.getByText('No target set.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('LinkedRuleCard', () => {
  it('invites the user to create a rule when none is linked', async () => {
    const onCreate = vi.fn();
    render(<LinkedRuleCard rule={null} onReconfigure={vi.fn()} onCreate={onCreate} />);

    expect(screen.getByText('No split rule yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Create Split Rule/ }));
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it('shows the allocation value and reconfigures an existing rule', async () => {
    const onReconfigure = vi.fn();
    render(<LinkedRuleCard rule={RULE} onReconfigure={onReconfigure} onCreate={vi.fn()} />);

    expect(screen.getByText('20%')).toBeInTheDocument();
    expect(screen.getByText(/Last Modified: Jan, 10 2026/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Reconfigure Rule/ }));
    expect(onReconfigure).toHaveBeenCalledOnce();
  });

  it('uses the stacked layout for beneficiary side panels', () => {
    render(
      <LinkedRuleCard
        layout="stacked"
        rule={{ ...RULE, method: 'fixed', value: 3_000_000 }}
        onReconfigure={vi.fn()}
        onCreate={vi.fn()}
      />,
    );

    expect(screen.getByText('Allocation Method & Value')).toBeInTheDocument();
    expect(screen.getByText('₦30,000')).toBeInTheDocument();
  });
});
