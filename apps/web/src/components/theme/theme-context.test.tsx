import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { ThemeSelector, ThemeToggleButton } from '@/components/ui/theme-toggle';

import { ThemeProvider } from './theme-context';
import { useTheme } from './use-theme';

function ThemeProbe() {
  const { theme, resolvedTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <ThemeToggleButton />
      <ThemeSelector />
    </div>
  );
}

function renderProbe() {
  return render(
    <ThemeProvider>
      <ThemeProbe />
    </ThemeProvider>,
  );
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
  });

  it('defaults to system and toggles between light and dark', async () => {
    const user = userEvent.setup();
    renderProbe();

    expect(screen.getByTestId('theme').textContent).toBe('system');
    expect(screen.getByTestId('resolved').textContent).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(screen.getByTestId('theme').textContent).toBe('dark');
    expect(screen.getByTestId('resolved').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('paysplit_theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(screen.getByTestId('theme').textContent).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('paysplit_theme')).toBe('light');
  });

  it('allows selecting Light, Dark, or System via ThemeSelector', async () => {
    const user = userEvent.setup();
    renderProbe();

    await user.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(screen.getByTestId('theme').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('radio', { name: 'System' }));
    expect(screen.getByTestId('theme').textContent).toBe('system');
    expect(window.localStorage.getItem('paysplit_theme')).toBe('system');
  });

  it('restores a stored preference on mount', async () => {
    window.localStorage.setItem('paysplit_theme', 'dark');
    renderProbe();

    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('dark'));
    expect(screen.getByTestId('resolved').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
