import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Modal } from './Modal';

describe('Modal', () => {
  it('renders the title, description, body and footer', () => {
    render(
      <Modal
        title="Create New Wallet"
        description="Configure a goal for your money."
        onClose={vi.fn()}
        footer={<button type="submit">Save</button>}
      >
        <p>Wallet fields</p>
      </Modal>,
    );

    expect(screen.getByRole('dialog', { name: 'Create New Wallet' })).toBeInTheDocument();
    expect(screen.getByText('Configure a goal for your money.')).toBeInTheDocument();
    expect(screen.getByText('Wallet fields')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('closes from the close button and Escape', async () => {
    const onClose = vi.fn();
    render(
      <Modal title="Edit Wallet" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('ignores Escape while a request is in flight', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Saving" onClose={onClose} isBusy>
        <p>Body</p>
      </Modal>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
