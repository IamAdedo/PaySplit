import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';

import { setupApi } from './setup.api';
import type { SetupProgress, SetupStepId, UpsertIncomeDto } from './setup.types';

export const setupKeys = {
  all: ['setup'] as const,
  income: () => [...setupKeys.all, 'income'] as const,
};

export function useIncomeQuery(accessToken: string) {
  return useQuery({
    queryKey: setupKeys.income(),
    queryFn: () => setupApi.getIncome(accessToken),
    enabled: accessToken !== '',
  });
}

export function useUpsertIncomeMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: UpsertIncomeDto) => setupApi.upsertIncome(accessToken, dto),
    onSuccess: async ({ income }) => {
      queryClient.setQueryData(setupKeys.income(), income);
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });
}

/**
 * Our API has no /setup/progress endpoint, so the checklist is derived from the
 * resources each step creates. The queries share their keys with the steps, so
 * react-query dedupes the requests.
 */
export function useSetupProgressQuery(accessToken: string): {
  data: SetupProgress | undefined;
  isPending: boolean;
} {
  const enabled = accessToken !== '';
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.settings(accessToken),
    enabled,
  });
  const wallets = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api.wallets(accessToken),
    enabled,
  });
  const beneficiaries = useQuery({
    queryKey: ['beneficiaries'],
    queryFn: () => api.beneficiaries(accessToken),
    enabled,
  });
  const splitRules = useQuery({
    queryKey: ['split-rules'],
    queryFn: () => api.splitRules(accessToken),
    enabled,
  });

  return {
    isPending:
      enabled &&
      (settings.isPending || wallets.isPending || beneficiaries.isPending || splitRules.isPending),
    data: {
      setupChecklist: {
        income: settings.data?.data.expectedSalaryDay != null,
        wallet: (wallets.data?.data.length ?? 0) > 0,
        beneficiary: (beneficiaries.data?.data.length ?? 0) > 0,
        rule: (splitRules.data?.data.length ?? 0) > 0,
      },
    },
  };
}

const STEP_IDS: SetupStepId[] = ['income', 'wallet', 'beneficiary', 'rule'];

export function getCompletedSetupSteps(progress: SetupProgress | undefined): Set<SetupStepId> {
  const done = new Set<SetupStepId>();
  const checklist = progress?.setupChecklist;
  if (!checklist || typeof checklist !== 'object') return done;

  const record = checklist as Record<string, unknown>;
  for (const id of STEP_IDS) {
    const value = record[id];
    if (
      value === true ||
      (value && typeof value === 'object' && Boolean((value as Record<string, unknown>).completed))
    ) {
      done.add(id);
    }
  }
  return done;
}
