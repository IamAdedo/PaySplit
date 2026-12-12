import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IncomeSettingsForm } from './IncomeSettingsForm';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function renderForm(income = null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <IncomeSettingsForm accessToken="access-1" income={income} />
    </QueryClientProvider>,
  );
}

describe('IncomeSettingsForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { phone: null, expectedSalaryDay: 25, notifications: {} } }),
    );
  });

  it('validates the income fields before saving', async () => {
    renderForm();

    fireEvent.submit(screen.getByLabelText('Employer').closest('form')!);

    expect(await screen.findByText('Employer is required')).toBeInTheDocument();
    expect(screen.getByText('Enter your monthly salary')).toBeInTheDocument();
    expect(screen.getByText('Choose your payday')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves the payday as the expected salary day', async () => {
    renderForm();
    const user = userEvent.setup();

    fireEvent.change(screen.getByLabelText('Employer'), {
      target: { value: 'Talent Nation' },
    });
    fireEvent.change(screen.getByLabelText('Monthly Salary Amount'), {
      target: { value: '850000' },
    });
    await user.click(screen.getByRole('combobox', { name: 'Expected Payday Day of Month' }));
    await user.click(screen.getByRole('option', { name: '25th' }));
    fireEvent.submit(screen.getByLabelText('Employer').closest('form')!);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/settings$/),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ expectedSalaryDay: 25 }),
        }),
      ),
    );
  });
});
