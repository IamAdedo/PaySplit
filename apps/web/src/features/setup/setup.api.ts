import { api } from '@/lib/api';

import type { Income, UpsertIncomeDto } from './setup.types';

const INCOME_DRAFT_KEY = 'paysplit.setupIncomeDraft';

type IncomeDraft = Pick<Income, 'employerName' | 'monthlyAmount'>;

function readIncomeDraft(): IncomeDraft | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(INCOME_DRAFT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as IncomeDraft;
  } catch {
    return null;
  }
}

/**
 * Our API has no /setup/income endpoint. The closest supported behaviour is the
 * settings resource, which stores the expected salary day; the employer name and
 * monthly amount have no server field and are kept as a local draft instead.
 */
export const setupApi = {
  /** null until the user has saved a payday or an employer/salary draft. */
  getIncome: async (accessToken: string): Promise<Income | null> => {
    const response = await api.settings(accessToken);
    const draft = readIncomeDraft();
    const paydayDay = response.data.expectedSalaryDay;
    if (paydayDay === null && draft === null) return null;
    return {
      employerName: draft?.employerName ?? '',
      monthlyAmount: draft?.monthlyAmount ?? 0,
      paydayDay: paydayDay ?? 0,
    };
  },

  upsertIncome: async (accessToken: string, dto: UpsertIncomeDto): Promise<{ income: Income }> => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(
        INCOME_DRAFT_KEY,
        JSON.stringify({ employerName: dto.employerName, monthlyAmount: dto.monthlyAmount }),
      );
    }
    await api.updateSettings(accessToken, { expectedSalaryDay: dto.paydayDay });
    return { income: dto };
  },
};
