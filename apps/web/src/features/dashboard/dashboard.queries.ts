import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useSalaryAccountQuery } from '@/features/salary-account/salary-account.queries';
import { api } from '@/lib/api';
import type { TransactionSummary } from '@/lib/api';

import { nextPayday, parseDay, toIsoDay } from './dashboard-format';
import type { CashFlow, CashFlowBucket, CashFlowParams, DashboardSummary } from './dashboard.types';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: () => [...dashboardKeys.all, 'summary'] as const,
  cashFlow: (params: CashFlowParams) => [...dashboardKeys.all, 'cash-flow', params] as const,
  recent: () => [...dashboardKeys.all, 'recent'] as const,
};

const PAGE_SIZE = 100;
/** The API caps a page at 100 items; the chart reads up to five pages of history. */
const MAX_TRANSACTION_PAGES = 5;

async function loadTransactions(
  accessToken: string,
  query: { from?: string; to?: string },
): Promise<TransactionSummary[]> {
  const items: TransactionSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_TRANSACTION_PAGES; page += 1) {
    const response = await api.transactions(accessToken, {
      ...query,
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
    items.push(...response.data.items);
    const next = response.data.nextCursor;
    if (!next) break;
    cursor = next;
  }
  return items;
}

export interface DashboardSummaryResult {
  data: DashboardSummary;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
}

/**
 * Composes the reference dashboard summary from the resources this API exposes:
 * me, settings, wallets, beneficiaries, split rules, salary account and cycles
 * (plus the latest cycle's payout lines for the salary partition).
 */
export function useDashboardSummaryQuery(accessToken: string): DashboardSummaryResult {
  const enabled = accessToken !== '';
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me(accessToken), enabled });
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
  const salaryAccount = useSalaryAccountQuery(accessToken, enabled);
  const cycles = useQuery({
    queryKey: ['cycles'],
    queryFn: () => api.cycles(accessToken),
    enabled,
  });

  const latestCycle = useMemo(() => {
    const list = [...(cycles.data?.data ?? [])];
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  }, [cycles.data]);

  const cycleDetail = useQuery({
    queryKey: ['cycles', latestCycle?.id],
    queryFn: () => api.cycle(accessToken, latestCycle?.id ?? ''),
    enabled: enabled && latestCycle !== undefined,
  });

  const summary = useMemo<DashboardSummary>(() => {
    const walletList = wallets.data?.data ?? [];
    const beneficiaryList = beneficiaries.data?.data ?? [];
    const ruleList = splitRules.data?.data ?? [];
    const walletIds = new Set(walletList.map((wallet) => wallet.id));
    const beneficiaryIds = new Set(beneficiaryList.map((beneficiary) => beneficiary.id));

    const incomeKobo = latestCycle?.incomeKobo ?? 0;
    const allocatedKobo = latestCycle?.totalDebitKobo ?? 0;
    const remainingKobo = Math.max(0, incomeKobo - allocatedKobo);
    const payoutLines = cycleDetail.data?.data.lines ?? [];
    const toWallets = payoutLines
      .filter((line) => walletIds.has(line.destinationId))
      .reduce((total, line) => total + line.payoutKobo, 0);
    const toBeneficiaries = payoutLines
      .filter((line) => beneficiaryIds.has(line.destinationId))
      .reduce((total, line) => total + line.payoutKobo, 0);

    const salary = salaryAccount.data;
    return {
      firstName: me.data?.data.firstName ?? null,
      kycStatus: me.data?.data.kycStatus ?? settings.data?.data.profile.kycStatus ?? 'not_started',
      salaryAccount: salary
        ? {
            accountName: salary.accountName,
            maskedAccountNumber: salary.maskedAccountNumber,
            status: salary.status,
            // SalaryAccount.balance is a placeholder 0: the endpoint returns identity only.
            balance: null,
          }
        : null,
      splitAllocation: {
        amount: allocatedKobo,
        activeRules: ruleList.filter((rule) => rule.status === 'active').length,
        percentOfSalary: incomeKobo > 0 ? Math.round((allocatedKobo / incomeKobo) * 100) : null,
      },
      wallets: {
        total: walletList.reduce((total, wallet) => total + wallet.balanceKobo, 0),
        activeCount: walletList.length,
        withTargetCount: walletList.filter((wallet) => wallet.targetKobo !== null).length,
      },
      nextSplitRun: {
        date: nextPayday(settings.data?.data.expectedSalaryDay),
        // Our API exposes no funding status for the next run.
        fundStatus: 'unavailable',
      },
      partition: {
        baselineSalary: incomeKobo,
        toWallets,
        toBeneficiaries,
        remaining: remainingKobo,
        remainingPercent: incomeKobo > 0 ? Math.round((remainingKobo / incomeKobo) * 100) : null,
      },
    };
  }, [
    me.data,
    settings.data,
    wallets.data,
    beneficiaries.data,
    splitRules.data,
    salaryAccount.data,
    latestCycle,
    cycleDetail.data,
  ]);

  const queries = [me, settings, wallets, beneficiaries, splitRules, salaryAccount, cycles];
  const error =
    me.error ??
    settings.error ??
    wallets.error ??
    beneficiaries.error ??
    splitRules.error ??
    salaryAccount.error ??
    cycles.error ??
    cycleDetail.error;

  return {
    data: summary,
    // isPending is also true for disabled queries; isLoading is pending AND fetching.
    isLoading: enabled && queries.some((query) => query.isLoading),
    isError: enabled && Boolean(error),
    error,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MONTHS = 9;

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function periodOf(date: Date, granularity: 'month' | 'day'): string {
  const iso = toIsoDay(date);
  return granularity === 'month' ? iso.slice(0, 7) : iso;
}

/**
 * Derives the reference cash-flow chart from the transaction ledger: wallet
 * allocations sit above the zero line, beneficiary transfers below it.
 */
export async function loadCashFlow(accessToken: string, params: CashFlowParams): Promise<CashFlow> {
  const now = new Date();
  const defaultFrom = startOfMonth(
    new Date(now.getFullYear(), now.getMonth() - (DEFAULT_MONTHS - 1), 1),
  );
  const from = parseDay(params.from) ?? defaultFrom;
  const to = parseDay(params.to) ?? now;
  const days = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;
  const granularity: 'month' | 'day' = days <= 62 ? 'day' : 'month';

  const transactions = await loadTransactions(accessToken, {
    from: toIsoDay(from),
    to: toIsoDay(to),
  });

  const buckets: CashFlowBucket[] = [];
  if (granularity === 'month') {
    const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
    const end = new Date(to.getFullYear(), to.getMonth(), 1);
    while (cursor.getTime() <= end.getTime()) {
      buckets.push({
        period: periodOf(cursor, granularity),
        inflow: 0,
        toWallets: 0,
        toBeneficiaries: 0,
        movedBack: 0,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
  } else {
    const cursor = new Date(from);
    while (cursor.getTime() <= to.getTime()) {
      buckets.push({
        period: periodOf(cursor, granularity),
        inflow: 0,
        toWallets: 0,
        toBeneficiaries: 0,
        movedBack: 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const byPeriod = new Map(buckets.map((bucket) => [bucket.period, bucket]));
  for (const transaction of transactions) {
    if (transaction.status !== 'success') continue;
    const bucket = byPeriod.get(periodOf(new Date(transaction.createdAt), granularity));
    if (!bucket) continue;
    if (transaction.type === 'wallet_allocation') bucket.toWallets += transaction.amountKobo;
    else if (transaction.type === 'beneficiary_transfer')
      bucket.toBeneficiaries += transaction.amountKobo;
    else if (transaction.type === 'salary_received') bucket.inflow += transaction.amountKobo;
    else if (transaction.type === 'wallet_to_salary') bucket.movedBack += transaction.amountKobo;
  }

  // Always compare calendar months, even on daily ranges: "from last month" stays truthful.
  const monthTotals = new Map<string, number>();
  for (const bucket of buckets) {
    const month = bucket.period.slice(0, 7);
    monthTotals.set(
      month,
      (monthTotals.get(month) ?? 0) + bucket.toWallets + bucket.toBeneficiaries,
    );
  }
  const currentMonth = toIsoDay(to).slice(0, 7);
  const previousMonth = toIsoDay(new Date(to.getFullYear(), to.getMonth() - 1, 1)).slice(0, 7);
  const current = monthTotals.get(currentMonth) ?? 0;
  const previous = monthTotals.get(previousMonth) ?? 0;
  return {
    from: toIsoDay(from),
    to: toIsoDay(to),
    granularity,
    buckets,
    monthOverMonth: {
      current,
      previous,
      changePercent:
        previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
    },
  };
}

export function useCashFlowQuery(accessToken: string, params: CashFlowParams) {
  return useQuery({
    queryKey: dashboardKeys.cashFlow(params),
    queryFn: () => loadCashFlow(accessToken, params),
    enabled: accessToken !== '',
    placeholderData: keepPreviousData,
  });
}

/**
 * Recent ledger entries. The reference uses a dedicated notifications feed; this
 * API has no user-facing notifications controller, so the dashboard derives its
 * notification stack and activity table from transactions instead.
 */
export function useRecentTransactionsQuery(accessToken: string) {
  return useQuery({
    queryKey: dashboardKeys.recent(),
    queryFn: () => api.transactions(accessToken, { limit: PAGE_SIZE }),
    enabled: accessToken !== '',
  });
}
