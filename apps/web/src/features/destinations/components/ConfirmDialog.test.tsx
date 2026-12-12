import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('confirms and cancels', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        title="Delete Trip Fund?"
        description="This cannot be undone."
        confirmLabel="Delete wallet"
        destructive
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole('alertdialog', { name: 'Delete Trip Fund?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete wallet' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('shows the error and disables the actions while loading', () => {
    render(
      <ConfirmDialog
        title="Remove beneficiary?"
        description="Their split rule is deleted too."
        confirmLabel="Remove"
        isLoading
        error={new Error('beneficiary is used by a split rule')}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('beneficiary is used by a split rule');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
  });
});
