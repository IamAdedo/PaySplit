import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SetupWizardModal } from './SetupWizardModal';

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

const WALLET = {
  id: 'w1',
  name: 'Rent',
  category: 'rent',
  targetKobo: null,
  description: null,
  balanceKobo: 0,
  targetProgressBps: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function mockResources(overrides: { expectedSalaryDay?: number; wallets?: unknown[] } = {}) {
  fetchMock.mockImplementation(async (url: string) => {
    const target = String(url);
    if (target.endsWith('/settings')) {
      return jsonResponse({
        data: { ...SETTINGS_DATA, expectedSalaryDay: overrides.expectedSalaryDay ?? null },
      });
    }
    if (target.endsWith('/wallets')) return jsonResponse({ data: overrides.wallets ?? [] });
    return jsonResponse({ data: [] });
  });
}

function renderModal(props: { onClose?: () => void; onComplete?: () => void } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onClose = props.onClose ?? vi.fn();
  const onComplete = props.onComplete ?? vi.fn();
  render(
    <QueryClientProvider client={client}>
      <SetupWizardModal accessToken="access-1" onClose={onClose} onComplete={onComplete} />
    </QueryClientProvider>,
  );
  return { onClose, onComplete };
}

describe('SetupWizardModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('renders the wizard title, stepper and the income step first', async () => {
    mockResources();
    renderModal();

    expect(
      screen.getByRole('heading', { name: 'Configure your Salary Partitions' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Complete 4 steps to activate automated payroll distribution.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Salary Income Source')).toBeInTheDocument();
    for (const title of ['Income', 'Wallets', 'Recipients', 'Rules']) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
  });

  it('moves to the next step and back again', async () => {
    mockResources();
    renderModal();

    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }));
    expect(await screen.findByText('Create First Wallet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go Back' }));
    expect(await screen.findByText('Salary Income Source')).toBeInTheDocument();
  });

  it('starts at the first incomplete step when progress is known', async () => {
    mockResources({ expectedSalaryDay: 25, wallets: [WALLET] });
    renderModal();

    expect(await screen.findByText('Create First Recipient/Beneficiary')).toBeInTheDocument();
  });

  it('closes from the close button', async () => {
    mockResources();
    const { onClose } = renderModal();

    fireEvent.click(await screen.findByRole('button', { name: 'Close setup' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
