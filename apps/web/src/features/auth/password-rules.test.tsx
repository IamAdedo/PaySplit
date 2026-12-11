import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PasswordRules } from './password-rules';

describe('PasswordRules', () => {
  it('lists every rule as unmet for an empty password', () => {
    render(<PasswordRules password="" />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(5);
    for (const item of items) {
      expect(item.className).not.toContain('text-success');
    }
  });

  it('marks every rule as met for a strong password', () => {
    render(<PasswordRules password="Abcdef1!" />);
    for (const item of screen.getAllByRole('listitem')) {
      expect(item.className).toContain('text-success');
    }
  });

  it('marks only the rules that are satisfied', () => {
    render(<PasswordRules password="abcdefgh" />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]?.className).toContain('text-success');
    expect(items[1]?.className).not.toContain('text-success');
    expect(items[2]?.className).toContain('text-success');
    expect(items[3]?.className).not.toContain('text-success');
    expect(items[4]?.className).not.toContain('text-success');
  });
});
