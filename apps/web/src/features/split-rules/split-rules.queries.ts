import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { SplitRuleCreate } from '@/lib/api';

export const splitRuleKeys = {
  all: ['split-rules'] as const,
  list: () => [...splitRuleKeys.all, 'list'] as const,
};

export function useSplitRulesQuery(accessToken: string) {
  return useQuery({
    queryKey: splitRuleKeys.list(),
    queryFn: () => api.splitRules(accessToken),
    enabled: accessToken !== '',
  });
}

export function useCreateSplitRuleMutation(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dto: SplitRuleCreate) => {
      const created = await api.createSplitRule(accessToken, dto);
      // Our API creates rules as drafts; the reference's primary button says "Activate".
      return api.activateSplitRule(accessToken, created.data.id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: splitRuleKeys.all }),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: splitRuleKeys.all }),
  });
}
