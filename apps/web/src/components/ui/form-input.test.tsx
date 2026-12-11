import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { FormInput } from './form-input';

describe('FormInput', () => {
  it('renders a labelled input', () => {
    render(<FormInput label="Email" placeholder="you@example.com" />);
    expect(screen.getByLabelText('Email')).toHaveAttribute('placeholder', 'you@example.com');
  });

  it('shows an error and marks the input invalid', () => {
    render(<FormInput label="Email" error="Email is required" />);
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Email is required')).toBeInTheDocument();
  });

  it('shows a hint when there is no error', () => {
    render(<FormInput label="Password" hint="At least 10 characters" type="password" />);
    expect(screen.getByText('At least 10 characters')).toBeInTheDocument();
  });

  it('toggles password visibility', async () => {
    render(<FormInput label="Password" type="password" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');

    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('hides the label visually when requested', () => {
    render(<FormInput label="Search" hideLabel />);
    expect(screen.getByLabelText('Search')).toBeInTheDocument();
    expect(screen.getByText('Search')).toHaveClass('sr-only');
  });
});
