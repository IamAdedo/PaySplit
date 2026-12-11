import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { OtpInput } from './otp-input';

describe('OtpInput', () => {
  it('renders one input per digit of the configured length', () => {
    render(<OtpInput value="" onChange={() => {}} length={4} />);
    expect(screen.getAllByRole('textbox')).toHaveLength(4);
  });

  it('shows the digits of the value', () => {
    render(<OtpInput value="12034" onChange={() => {}} />);
    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    expect(inputs.map((input) => input.value).join('')).toBe('12034');
  });

  it('reports a typed digit and moves focus to the next input', async () => {
    const onChange = vi.fn();
    render(<OtpInput value="" onChange={onChange} />);
    const inputs = screen.getAllByRole('textbox');

    await userEvent.type(inputs[0]!, '7');
    expect(onChange).toHaveBeenCalledWith('7');
    expect(inputs[1]).toHaveFocus();
  });

  it('fills every digit from a paste', () => {
    const onChange = vi.fn();
    render(<OtpInput value="" onChange={onChange} />);
    fireEvent.paste(screen.getAllByRole('textbox')[0]!, {
      clipboardData: { getData: () => '123456' },
    });
    expect(onChange).toHaveBeenCalledWith('123456');
  });

  it('disables every input when disabled', () => {
    render(<OtpInput value="" onChange={() => {}} disabled />);
    for (const input of screen.getAllByRole('textbox')) {
      expect(input).toBeDisabled();
    }
  });
});
