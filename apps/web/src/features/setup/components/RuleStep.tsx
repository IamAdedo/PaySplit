'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { percentToBps } from '@paysplit/shared';
import { useEffect, type InputHTMLAttributes, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { FormSelect } from '@/components/ui/form-select';
import { MoneyInput } from '@/components/ui/money-input';
import { api } from '@/lib/api';
import type { BeneficiarySummary, SplitRuleCreate, WalletSummary } from '@/lib/api';
import { formatKobo, nairaToKobo, parseNaira } from '@/lib/money';
import { cn } from '@/lib/utils';

import { StepFooter, StepHeading } from './StepFooter';

type SplitDestinationType = 'wallet' | 'beneficiary';

// Our API caps priorities at 10 (splitRuleCreateSchema); the reference allowed 100.
const SPLIT_RULE_PRIORITY = { min: 1, max: 10, default: 10 } as const;

const PRIORITY_OPTIONS = Array.from({ length: SPLIT_RULE_PRIORITY.max }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));

const ruleSchema = z
  .object({
    name: z.string().trim().min(1, 'Rule name is required').max(50, 'Keep it under 50 characters'),
    priority: z.string(),
    destinationType: z.enum(['wallet', 'beneficiary']),
    walletId: z.string(),
    beneficiaryId: z.string(),
    method: z.enum(['fixed', 'percent']),
    value: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.destinationType === 'wallet' && !v.walletId) {
      ctx.addIssue({ code: 'custom', path: ['walletId'], message: 'Choose a wallet' });
    }
    if (v.destinationType === 'beneficiary' && !v.beneficiaryId) {
      ctx.addIssue({ code: 'custom', path: ['beneficiaryId'], message: 'Choose a beneficiary' });
    }
    if (v.method === 'fixed') {
      if (!((parseNaira(v.value) ?? 0) > 0)) {
        ctx.addIssue({ code: 'custom', path: ['value'], message: 'Enter an amount' });
      }
    } else {
      const percent = Number(v.value);
      if (!(percent > 0 && percent <= 100) || !/^\d+(\.\d{1,2})?$/.test(v.value)) {
        ctx.addIssue({
          code: 'custom',
          path: ['value'],
          message: 'Enter a percentage from 0.01 to 100 (max 2 decimals)',
        });
      }
    }
  });

type RuleFormValues = z.infer<typeof ruleSchema>;

const walletLabel = (w: WalletSummary) => `${w.name} (current bal: ${formatKobo(w.balanceKobo)})`;
const beneficiaryLabel = (b: BeneficiarySummary) =>
  [b.accountName ?? 'Beneficiary', b.maskedAccountNumber].filter(Boolean).join(' · ');

interface RuleStepProps {
  accessToken: string;
  /** Ids created earlier in this wizard, preselected as the destination. */
  preferredWalletId?: string;
  preferredBeneficiaryId?: string;
  onComplete: () => void;
}

export function RuleStep({
  accessToken,
  preferredWalletId,
  preferredBeneficiaryId,
  onComplete,
}: RuleStepProps) {
  const queryClient = useQueryClient();
  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api.wallets(accessToken),
    enabled: accessToken !== '',
  });
  const beneficiariesQuery = useQuery({
    queryKey: ['beneficiaries'],
    queryFn: () => api.beneficiaries(accessToken),
    enabled: accessToken !== '',
  });
  const createRule = useMutation({
    mutationFn: (body: SplitRuleCreate) =>
      api.createSplitRule(accessToken, body).then((response) => response.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['split-rules'] }),
  });
  const wallets = walletsQuery.data?.data ?? [];
  const beneficiaries = beneficiariesQuery.data?.data ?? [];

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    clearErrors,
    formState: { errors },
  } = useForm<RuleFormValues>({
    resolver: zodResolver(ruleSchema),
    defaultValues: {
      name: '',
      priority: String(SPLIT_RULE_PRIORITY.default),
      destinationType: 'wallet',
      walletId: preferredWalletId ?? '',
      beneficiaryId: preferredBeneficiaryId ?? '',
      method: 'fixed',
      value: '',
    },
  });

  const [destinationType, method] = useWatch({
    control,
    name: ['destinationType', 'method'],
  });

  // Once lists load, fall back to the first wallet / beneficiary if nothing was preselected.
  const firstWalletId = wallets[0]?.id;
  const firstBeneficiaryId = beneficiaries[0]?.id;
  useEffect(() => {
    if (firstWalletId && !getValues('walletId')) setValue('walletId', firstWalletId);
  }, [firstWalletId, getValues, setValue]);
  useEffect(() => {
    if (firstBeneficiaryId && !getValues('beneficiaryId')) {
      setValue('beneficiaryId', firstBeneficiaryId);
    }
  }, [firstBeneficiaryId, getValues, setValue]);

  const onSubmit = (values: RuleFormValues) => {
    const isWallet = values.destinationType === 'wallet';
    createRule.mutate(
      {
        name: values.name,
        priority: Number(values.priority),
        destinationType: values.destinationType,
        destinationId: isWallet ? values.walletId : values.beneficiaryId,
        kind: values.method,
        value:
          values.method === 'fixed'
            ? nairaToKobo(parseNaira(values.value) ?? 0)
            : percentToBps(Number(values.value)),
      },
      { onSuccess: onComplete },
    );
  };

  const setMethod = (next: 'fixed' | 'percent') => {
    if (next === method) return;
    setValue('method', next);
    setValue('value', '');
    clearErrors('value');
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <StepHeading>Create First Split Rule</StepHeading>
      <div className="space-y-4">
        <FormAlert error={createRule.error} fallback="Unable to create the split rule." />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInput
            label="Rule Name *"
            placeholder="e.g Payment for gbese"
            maxLength={50}
            error={errors.name?.message}
            {...register('name')}
          />
          <FormSelect
            label="Priority"
            options={PRIORITY_OPTIONS}
            hint="Lower runs first"
            {...register('priority')}
          />
        </div>

        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 text-sm font-medium text-ink-label">Destination Type *</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DestinationOption
              value="wallet"
              selected={destinationType === 'wallet'}
              title="Move to Wallet"
              description="Internal budget, savings account"
              icon={<WalletIcon />}
              {...register('destinationType')}
            />
            <DestinationOption
              value="beneficiary"
              selected={destinationType === 'beneficiary'}
              title="Send to Beneficiary"
              description="External bank payout"
              icon={<PeopleIcon />}
              {...register('destinationType')}
            />
          </div>
        </fieldset>

        {destinationType === 'wallet' ? (
          <FormSelect
            key="wallet"
            label="Select Wallet *"
            placeholder={
              walletsQuery.isPending
                ? 'Loading wallets…'
                : wallets.length
                  ? 'Select wallet'
                  : 'No wallets yet — create one first'
            }
            options={wallets.map((w) => ({ value: w.id, label: walletLabel(w) }))}
            error={errors.walletId?.message}
            {...register('walletId')}
          />
        ) : (
          <FormSelect
            key="beneficiary"
            label="Select Beneficiary *"
            placeholder={
              beneficiariesQuery.isPending
                ? 'Loading beneficiaries…'
                : beneficiaries.length
                  ? 'Select beneficiary'
                  : 'No beneficiaries yet — add one first'
            }
            options={beneficiaries.map((b) => ({ value: b.id, label: beneficiaryLabel(b) }))}
            error={errors.beneficiaryId?.message}
            {...register('beneficiaryId')}
          />
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium text-ink-label">Allocation Method &amp; Value *</p>
          <div role="radiogroup" className="inline-flex rounded-xl bg-surface-muted p-1">
            {(
              [
                ['fixed', 'Fix Amount (₦)'],
                ['percent', 'Percentage (%)'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={method === value}
                onClick={() => setMethod(value)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  method === value
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink-label',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Controller
            control={control}
            name="value"
            render={({ field }) =>
              method === 'fixed' ? (
                <MoneyInput
                  label="Amount"
                  hideLabel
                  placeholder="e.g ₦30,000"
                  error={errors.value?.message}
                  {...field}
                />
              ) : (
                <FormInput
                  label="Percentage of salary"
                  hideLabel
                  placeholder="e.g 20"
                  inputMode="decimal"
                  autoComplete="off"
                  error={errors.value?.message}
                  {...field}
                  onChange={(e) => field.onChange(e.target.value.replace(/[^\d.]/g, ''))}
                />
              )
            }
          />
        </div>
      </div>

      <StepFooter>
        <Button type="submit" fullWidth isLoading={createRule.isPending}>
          Complete Setup &amp; Launch Dashboard
        </Button>
      </StepFooter>
    </form>
  );
}

type DestinationOptionProps = InputHTMLAttributes<HTMLInputElement> & {
  value: SplitDestinationType;
  selected: boolean;
  title: string;
  description: string;
  icon: ReactNode;
};

function DestinationOption({
  selected,
  title,
  description,
  icon,
  ...inputProps
}: DestinationOptionProps) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors',
        selected ? 'border-ink ring-1 ring-ink' : 'border-border-subtle hover:border-border',
      )}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="block truncate text-sm text-ink-muted">{description}</span>
      </span>
      <input type="radio" className="h-5 w-5 accent-ink" {...inputProps} />
    </label>
  );
}

const WalletIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M9 3h6l-1.5 3h-3zM10.5 6.5C6 8.5 4 12.3 4 15.6 4 19.2 7 21 12 21s8-1.8 8-5.4c0-3.3-2-7.1-6.5-9.1z" />
    <text
      x="12"
      y="17.5"
      textAnchor="middle"
      fontSize="8"
      fontWeight="700"
      className="fill-surface"
    >
      $
    </text>
  </svg>
);

const PeopleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="9" cy="7" r="3" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M3 19c0-3.3 2.7-6 6-6s6 2.7 6 6zM14.5 19c0-2-.6-3.6-1.6-4.8A4.5 4.5 0 0 1 21.5 17v2z" />
  </svg>
);
