import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, ApiError } from '@/lib/api';
import type { SalaryAccountSummary } from '@/lib/api';

import type { SalaryAccount, SimulateCreditDto } from './salary-account.types';

export const salaryAccountKeys = {
  all: ['salary-account'] as const,
};

const NOT_ISSUED: SalaryAccount = {
  status: 'not_issued',
  accountNumber: null,
  maskedAccountNumber: null,
  bankName: null,
  accountName: null,
  accounts: [],
  actionRequired: null,
  balance: 0,
  currency: 'NGN',
};

function toSalaryAccount(summary: SalaryAccountSummary): SalaryAccount {
  const accountNumber = summary.accountNumber || null;
  return {
    status: summary.status,
    accountNumber,
    maskedAccountNumber: accountNumber ? `****${accountNumber.slice(-4)}` : null,
    bankName: summary.bankName || null,
    accountName: summary.accountName || null,
    accounts: accountNumber
      ? [
          {
            bankName: summary.bankName,
            accountNumber,
            accountName: summary.accountName,
          },
        ]
      : [],
    actionRequired: null,
    // Our endpoint returns the account identity only, not a balance.
    balance: 0,
    currency: 'NGN',
  };
}

export function useSalaryAccountQuery(accessToken: string, enabled = true) {
  return useQuery({
    queryKey: salaryAccountKeys.all,
    queryFn: async (): Promise<SalaryAccount> => {
      try {
        const response = await api.salaryAccount(accessToken);
        return toSalaryAccount(response.data);
      } catch (error) {
        // Not provisioned yet: the reference treats this as "not issued" too.
        if (error instanceof ApiError && error.status === 404) return NOT_ISSUED;
        throw error;
      }
    },
    enabled: enabled && accessToken !== '',
    retry: false,
  });
}

/**
 * Our API has no /salary-account/simulate-credit endpoint. The closest supported
 * flow is POST /cycles/run-now: it runs the split rules against the entered
 * income instead of faking a credit on the salary account.
 */
export function useSimulateCreditMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: SimulateCreditDto) => api.runNow(accessToken, dto.amount),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useProvisionSalaryAccountMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.provisionSalaryAccount(accessToken).then((response) => response.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: salaryAccountKeys.all }),
  });
}

/**
 * Shown in development/test, or in a build made with
 * NEXT_PUBLIC_ENABLE_SALARY_SIMULATION=true (the reference used Vite env).
 */
export const isSalarySimulationEnabled =
  process.env.NODE_ENV !== 'production' ||
  process.env.NEXT_PUBLIC_ENABLE_SALARY_SIMULATION === 'true';
