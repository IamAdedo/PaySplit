import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IncomeStep } from './IncomeStep';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const SETTINGS_DATA = {
  profile: {
    id: 'u1',
    email: 'sola@example.test',
    phone: null,
    legalName: null,
    kycStatus: 'unverified',
  },
  expectedSalaryDay: null as number | null,
  notifications: {},
  salaryAccount: null,
};

function renderStep(props: { onNext?: () => void; onSkip?: () => void } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onNext = props.onNext ?? vi.fn();
  const onSkip = props.onSkip ?? vi.fn();
  render(
    <QueryClientProvider client={client}>
      <IncomeStep accessToken="access-1" onNext={onNext} onSkip={onSkip} />
    </QueryClientProvider>,
  );
  return { onNext, onSkip };
}

describe('IncomeStep', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('prefills the payday already saved on the settings resource', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { ...SETTINGS_DATA, expectedSalaryDay: 25 } }),
    );
    renderStep();

    expect(await screen.findByLabelText('Employer')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Expected Payday Day of Month' })).toHaveProperty(
      'value',
      '25th',
    );
  });

  it('validates the salary fields before submitting', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: SETTINGS_DATA }));
    renderStep();

    fireEvent.submit((await screen.findByRole('button', { name: 'Next' })).closest('form')!);

    expect(await screen.findByText('Employer is required')).toBeInTheDocument();
    expect(screen.getByText('Enter your monthly salary')).toBeInTheDocument();
    expect(screen.getByText('Choose your payday')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1); // only the settings load
  });

  it('saves the payday to settings and moves on', async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/settings') && init?.method === 'PATCH') {
        return jsonResponse({
          data: { phone: null, expectedSalaryDay: 25, notifications: {} },
        });
      }
      return jsonResponse({ data: SETTINGS_DATA });
    });
    const { onNext } = renderStep();
    const user = userEvent.setup();

    fireEvent.change(await screen.findByLabelText('Employer'), {
      target: { value: 'Talent Nation' },
    });
    fireEvent.change(screen.getByLabelText('Monthly Salary Amount'), {
      target: { value: '850000' },
    });
    await user.click(screen.getByRole('combobox', { name: 'Expected Payday Day of Month' }));
    await user.click(screen.getByRole('option', { name: '25th' }));
    fireEvent.submit(screen.getByRole('button', { name: 'Next' }).closest('form')!);

    await waitFor(() => expect(onNext).toHaveBeenCalled());
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(patch?.[0]).toContain('/settings');
    expect(JSON.parse(String(patch?.[1].body))).toEqual({ expectedSalaryDay: 25 });
  });

  it('skips to the next step without saving', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: SETTINGS_DATA }));
    const { onSkip } = renderStep();

    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }));

    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.every(([, init]) => init?.method !== 'PATCH')).toBe(true);
  });
});
