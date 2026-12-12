import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RuleStep } from './RuleStep';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const WALLET = {
  id: 'w1',
  name: 'Rent',
  category: 'rent',
  targetKobo: null,
  description: null,
  balanceKobo: 5000000,
  targetProgressBps: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const BENEFICIARY = {
  id: 'b1',
  name: 'Ada',
  category: 'family',
  bankCode: '058',
  accountName: 'ADA LOVELACE',
  maskedAccountNumber: '****6789',
  narration: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const RULE = {
  id: 'r1',
  name: 'Rent rule',
  destinationType: 'wallet',
  destinationId: 'w1',
  destinationName: 'Rent',
  kind: 'fixed',
  value: 3000000,
  priority: 10,
  status: 'draft',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderStep(props: { onComplete?: () => void } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onComplete = props.onComplete ?? vi.fn();
  render(
    <QueryClientProvider client={client}>
      <RuleStep accessToken="access-1" onComplete={onComplete} />
    </QueryClientProvider>,
  );
  return { onComplete };
}

function mockResources() {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (target.endsWith('/wallets')) return jsonResponse({ data: [WALLET] });
    if (target.endsWith('/beneficiaries')) return jsonResponse({ data: [BENEFICIARY] });
    if (target.endsWith('/split-rules') && init?.method === 'POST') {
      return jsonResponse({ data: RULE });
    }
    return jsonResponse({ data: [] });
  });
}

describe('RuleStep', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('validates the rule name and allocation value', async () => {
    mockResources();
    renderStep();

    fireEvent.submit(
      (await screen.findByRole('button', { name: /Complete Setup/ })).closest('form')!,
    );

    expect(await screen.findByText('Rule name is required')).toBeInTheDocument();
    expect(screen.getByText('Enter an amount')).toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([, init]) => init?.method !== 'POST')).toBe(true);
  });

  it('creates a fixed wallet rule with the wallet preselected', async () => {
    mockResources();
    const { onComplete } = renderStep();
    const user = userEvent.setup();

    await screen.findByRole('button', { name: /Complete Setup/ });
    fireEvent.change(screen.getByLabelText('Rule Name *'), {
      target: { value: 'Rent rule' },
    });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '30000' } });
    await user.click(screen.getByRole('combobox', { name: 'Select Wallet *' }));
    await user.click(await screen.findByRole('option', { name: /Rent/ }));
    fireEvent.submit(screen.getByRole('button', { name: /Complete Setup/ }).closest('form')!);

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(post?.[0]).toContain('/split-rules');
    expect(JSON.parse(String(post?.[1].body))).toEqual({
      name: 'Rent rule',
      destinationType: 'wallet',
      destinationId: 'w1',
      kind: 'fixed',
      value: 3000000,
      priority: 10,
    });
  });

  it('sends percentage rules as basis points to a beneficiary', async () => {
    mockResources();
    const { onComplete } = renderStep();
    const user = userEvent.setup();

    await screen.findByRole('button', { name: /Complete Setup/ });
    fireEvent.change(screen.getByLabelText('Rule Name *'), {
      target: { value: 'School fees' },
    });
    fireEvent.click(screen.getByRole('radio', { name: /Send to Beneficiary/ }));
    await user.click(screen.getByRole('radio', { name: 'Percentage (%)' }));
    fireEvent.change(screen.getByLabelText('Percentage of salary'), {
      target: { value: '20' },
    });
    await user.click(screen.getByRole('combobox', { name: 'Select Beneficiary *' }));
    await user.click(await screen.findByRole('option', { name: /ADA LOVELACE/ }));
    fireEvent.submit(screen.getByRole('button', { name: /Complete Setup/ }).closest('form')!);

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1].body))).toEqual({
      name: 'School fees',
      destinationType: 'beneficiary',
      destinationId: 'b1',
      kind: 'percent',
      value: 2000,
      priority: 10,
    });
  });
});
