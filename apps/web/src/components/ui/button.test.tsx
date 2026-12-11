import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './button';

describe('Button', () => {
  it('renders its label and handles clicks', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is disabled and shows a spinner while loading', () => {
    render(<Button isLoading>Saving</Button>);
    const button = screen.getByRole('button', { name: /saving/i });
    expect(button).toBeDisabled();
    expect(button.querySelector('svg')).not.toBeNull();
  });

  it('supports variants and full width', () => {
    render(
      <Button variant="secondary" fullWidth>
        Next
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Next' });
    expect(button.className).toContain('w-full');
    expect(button.className).toContain('border');
  });

  it('keeps the legacy brand variant as the primary style', () => {
    render(<Button variant="brand">Get started</Button>);
    expect(screen.getByRole('button', { name: 'Get started' }).className).toContain('bg-brand');
  });
});
