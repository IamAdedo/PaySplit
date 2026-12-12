import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError, api } from '@/lib/api';
import type { SplitRuleCreate } from '@/lib/api';

export const splitRuleKeys = {
  all: ['split-rules'] as const,
  list: () => [...splitRuleKeys.all, 'list'] as const,
  baseline: () => [...splitRuleKeys.all, 'baseline'] as const,
};

export function useSplitRulesQuery(accessToken: string) {
  return useQuery({
    queryKey: splitRuleKeys.list(),
    queryFn: () => api.splitRules(accessToken),
    enabled: accessToken !== '',
  });
}

/**
 * Monthly salary baseline for the allocation summary. Our API has no
 * /split-rules/summary endpoint; the closest supported source is the salary the
 * user saved on their plan (GET /plan). No plan yet = no baseline.
 */
export function useSalaryBaselineQuery(accessToken: string) {
  return useQuery({
    queryKey: splitRuleKeys.baseline(),
    queryFn: async (): Promise<number> => {
      try {
        const plan = await api.plan(accessToken);
        return typeof plan.data?.expectedKobo === 'number' ? plan.data.expectedKobo : 0;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return 0;
        throw error;
      }
    },
    enabled: accessToken !== '',
    retry: false,
  });
}

const invalidateRulesAndDestinations = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: splitRuleKeys.all }),
    queryClient.invalidateQueries({ queryKey: ['wallets'] }),
    queryClient.invalidateQueries({ queryKey: ['beneficiaries'] }),
  ]);

export function useCreateSplitRuleMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dto: SplitRuleCreate) => {
      const created = await api.createSplitRule(accessToken, dto);
      // Our API creates rules as drafts; the reference's primary button says "Activate".
      return api.activateSplitRule(accessToken, created.data.id);
    },
    onSuccess: () => invalidateRulesAndDestinations(queryClient),
  });
}

export function useUpdateSplitRuleMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...dto
    }: {
      id: string;
      name?: string;
      kind?: 'fixed' | 'percent';
      value?: number;
      priority?: number;
    }) => api.updateSplitRule(accessToken, id, dto),
    onSuccess: () => invalidateRulesAndDestinations(queryClient),
  });
}

/** The reference toggles a rule between paused and active; our API has activate/pause routes. */
export function useSetSplitRuleStatusMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'paused' }) =>
      status === 'active'
        ? api.activateSplitRule(accessToken, id)
        : api.pauseSplitRule(accessToken, id),
    onSuccess: () => invalidateRulesAndDestinations(queryClient),
  });
}

export function useDeleteSplitRuleMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteSplitRule(accessToken, id),
    onSuccess: () => invalidateRulesAndDestinations(queryClient),
  });
}
