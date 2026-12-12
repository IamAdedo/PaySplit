import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PersonalDetailsForm } from './PersonalDetailsForm';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PersonalDetailsForm
        accessToken="access-1"
        firstName="Ada"
        lastName="Okafor"
        email="ada@example.test"
        phoneNumber="+2348031234567"
        namesLocked
        countries={[]}
      />
    </QueryClientProvider>,
  );
}

describe('PersonalDetailsForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { phone: '+2348099999999', expectedSalaryDay: null } }),
    );
  });

  it('locks the names once identity is verified', () => {
    renderForm();

    expect(screen.getByLabelText('First name')).toBeDisabled();
    expect(screen.getByLabelText('Last name')).toBeDisabled();
    expect(
      screen.getByText("Your name matches your verified ID, so it can't be changed here."),
    ).toBeInTheDocument();
  });

  it('rejects a phone number that is too short', async () => {
    renderForm();

    fireEvent.change(screen.getByLabelText('Phone Number'), { target: { value: '123' } });
    fireEvent.submit(screen.getByLabelText('Phone Number').closest('form')!);

    expect(await screen.findByText('Enter a valid phone number')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves the phone number through the settings endpoint', async () => {
    renderForm();

    fireEvent.change(screen.getByLabelText('Phone Number'), { target: { value: '8099999999' } });
    fireEvent.submit(screen.getByLabelText('Phone Number').closest('form')!);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/settings$/),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ phone: '+2348099999999' }),
        }),
      ),
    );
  });
});
