'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { FormSelect } from '@/components/ui/form-select';
import { MoneyInput } from '@/components/ui/money-input';
import { ApiError } from '@/lib/api';
import { formatKobo, formatNairaInput, koboToNaira, nairaToKobo, parseNaira } from '@/lib/money';
import { useAccessToken } from '@/lib/use-access-token';
import { cn } from '@/lib/utils';

import { Modal } from '@/features/destinations/components/Modal';
import { useBeneficiaryPageQuery } from '@/features/beneficiaries/beneficiaries.queries';
import { useWalletViewsQuery } from '@/features/wallets/wallets.queries';

import {
  useCreateSplitRuleMutation,
  useSplitRulesQuery,
  useUpdateSplitRuleMutation,
} from './split-rules.queries';
import type { LinkedRule, SplitDestinationType, SplitMethod } from './split-rule.types';

const PRIORITY_OPTIONS = Array.from({ length: 10 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));

const ruleSchema = z
  .object({
    name: z.string().trim().min(1, 'Rule name is required').max(50, 'Keep it under 50 characters'),
    priority: z.string(),
    method: z.enum(['fixed', 'percentage']),
    value: z.string(),
    /** Only used when the modal is opened without a fixed destination ("Add New Rule"). */
    pickDestination: z.boolean(),
    destinationType: z.enum(['wallet', 'beneficiary']),
    walletId: z.string(),
    beneficiaryId: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.pickDestination) {
      if (values.destinationType === 'wallet' && !values.walletId) {
        ctx.addIssue({ code: 'custom', path: ['walletId'], message: 'Choose a wallet' });
      }
      if (values.destinationType === 'beneficiary' && !values.beneficiaryId) {
        ctx.addIssue({ code: 'custom', path: ['beneficiaryId'], message: 'Choose a beneficiary' });
      }
    }
    if (values.method === 'fixed') {
      if (!((parseNaira(values.value) ?? 0) > 0)) {
        ctx.addIssue({ code: 'custom', path: ['value'], message: 'Enter an amount' });
      }
      return;
    }
    const percent = Number(values.value);
    if (!(percent > 0 && percent <= 100) || !/^\d+(\.\d{1,2})?$/.test(values.value)) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Enter a percentage from 0.01 to 100 (max 2 decimals)',
      });
    }
  });

type RuleFormValues = z.infer<typeof ruleSchema>;

export interface RuleDestination {
  type: SplitDestinationType;
  id: string;
  name: string;
  /** e.g. "Current bal: ₦220,000" or "Zenith Bank PLC · *****4857" */
  detail?: string;
}

interface SplitRuleFormModalProps {
  /**
   * The wallet or beneficiary this rule pays into. Leave it out for "Add New Rule":
   * the modal then shows the Move to Wallet / Send to Beneficiary picker.
   */
  destination?: RuleDestination;
  /** Present = "Reconfigure Rule" (PATCH); absent = create a rule for this destination. */
  rule?: LinkedRule | null;
  onClose: () => void;
  onSaved?: () => void;
}

const ruleToValue = (rule: LinkedRule) =>
  rule.method === 'fixed' ? formatNairaInput(String(koboToNaira(rule.value))) : String(rule.value);

export function SplitRuleFormModal({
  destination,
  rule,
  onClose,
  onSaved,
}: SplitRuleFormModalProps) {
  const accessToken = useAccessToken();
  const createRule = useCreateSplitRuleMutation(accessToken);
  const updateRule = useUpdateSplitRuleMutation(accessToken);
  const isEdit = Boolean(rule);
  const mutation = isEdit ? updateRule : createRule;
  const pickDestination = !destination;

  const {
    register,
    control,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<RuleFormValues>({
    resolver: zodResolver(ruleSchema),
    defaultValues: {
      name: rule?.name ?? destination?.name ?? '',
      priority: String(rule?.priority ?? 1),
      method: rule?.method ?? 'percentage',
      value: rule ? ruleToValue(rule) : '',
      pickDestination,
      destinationType: destination?.type ?? 'wallet',
      walletId: '',
      beneficiaryId: '',
    },
  });

  const method = useWatch({ control, name: 'method' });
  const destinationType = useWatch({ control, name: 'destinationType' });
  const walletId = useWatch({ control, name: 'walletId' });
  const beneficiaryId = useWatch({ control, name: 'beneficiaryId' });
  const picker = useDestinationOptions(accessToken, pickDestination);

  const setMethod = (next: SplitMethod) => {
    if (next === method) return;
    setValue('method', next);
    setValue('value', '');
    clearErrors('value');
  };

  const onSubmit = (values: RuleFormValues) => {
    const kind = values.method === 'fixed' ? 'fixed' : 'percent';
    // Fixed rules are kobo; percentage rules are basis points on our API.
    const value =
      values.method === 'fixed'
        ? nairaToKobo(parseNaira(values.value) ?? 0)
        : Math.round(Number(values.value) * 100);
    const done = { onSuccess: () => (onSaved ?? onClose)() };

    if (rule) {
      updateRule.mutate(
        { id: rule.id, name: values.name, priority: Number(values.priority), kind, value },
        done,
      );
      return;
    }
    const target = destination ?? {
      type: values.destinationType,
      id: values.destinationType === 'wallet' ? values.walletId : values.beneficiaryId,
    };
    createRule.mutate(
      {
        name: values.name,
        destinationType: target.type,
        destinationId: target.id,
        kind,
        value,
        priority: Number(values.priority),
      },
      done,
    );
  };

  // Our ApiError carries the status, not the reference's error code.
  const hasRuleAlready = createRule.error instanceof ApiError && createRule.error.status === 409;
  const pickedName =
    destinationType === 'wallet'
      ? picker.wallets.find((w) => w.value === walletId)?.name
      : picker.beneficiaries.find((b) => b.value === beneficiaryId)?.name;
  const destinationName = destination?.name ?? pickedName ?? 'This destination';

  return (
    <Modal
      title={isEdit ? 'Reconfigure Split Rule' : 'Create Split Rule'}
      description="Configure automatic distribution of incoming funds."
      onClose={onClose}
      isBusy={mutation.isPending}
      footer={
        <Button type="submit" form="split-rule-form" fullWidth isLoading={mutation.isPending}>
          {isEdit ? 'Save Changes' : 'Activate Split Rule'}
        </Button>
      }
    >
      <form id="split-rule-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        {hasRuleAlready ? (
          <p
            role="alert"
            className="rounded-xl border border-[#FEDF89] bg-warning-soft px-3.5 py-2.5 text-sm text-warning"
          >
            {destinationName} already has a split rule. Close this and use “Reconfigure Rule” to
            change it.
          </p>
        ) : (
          <FormAlert error={mutation.error} fallback="Unable to save the split rule." />
        )}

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

        {destination ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-ink-label">
              {destination.type === 'wallet' ? 'Wallet' : 'Beneficiary'}
            </p>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-3">
              <span className="truncate text-[15px] font-medium text-ink">{destination.name}</span>
              {destination.detail && (
                <span className="shrink-0 text-sm text-ink-muted">{destination.detail}</span>
              )}
            </div>
          </div>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium text-ink-label">
                Destination Type *
              </legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DestinationOption
                  value="wallet"
                  selected={destinationType === 'wallet'}
                  title="Move to Wallet"
                  description="Internal budget, savings account"
                  icon={<WalletGlyph />}
                  {...register('destinationType')}
                />
                <DestinationOption
                  value="beneficiary"
                  selected={destinationType === 'beneficiary'}
                  title="Send to Beneficiary"
                  description="External bank payout"
                  icon={<PeopleGlyph />}
                  {...register('destinationType')}
                />
              </div>
            </fieldset>

            {destinationType === 'wallet' ? (
              <FormSelect
                key="wallet"
                label="Select Wallet *"
                placeholder={
                  picker.isLoading
                    ? 'Loading wallets…'
                    : picker.wallets.length
                      ? 'Select wallet'
                      : 'No wallet without a rule — create one first'
                }
                options={picker.wallets}
                hint={
                  picker.hiddenWallets > 0
                    ? 'Wallets that already have a rule are not listed.'
                    : undefined
                }
                error={errors.walletId?.message}
                {...register('walletId')}
              />
            ) : (
              <FormSelect
                key="beneficiary"
                label="Select Beneficiary *"
                placeholder={
                  picker.isLoading
                    ? 'Loading beneficiaries…'
                    : picker.beneficiaries.length
                      ? 'Select beneficiary'
                      : 'No beneficiary without a rule — add one first'
                }
                options={picker.beneficiaries}
                hint={
                  picker.hiddenBeneficiaries > 0
                    ? 'Beneficiaries that already have a rule are not listed.'
                    : undefined
                }
                error={errors.beneficiaryId?.message}
                {...register('beneficiaryId')}
              />
            )}
          </>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium text-ink-label">Allocation Method &amp; Value *</p>
          <div role="radiogroup" className="inline-flex rounded-xl bg-surface-muted p-1">
            {(
              [
                ['fixed', 'Fix Amount (₦)'],
                ['percentage', 'Percentage (%)'],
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
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ destination picker */

/** A destination can have only one rule, so taken ones are left out. */
function useDestinationOptions(accessToken: string, enabled: boolean) {
  const walletsQuery = useWalletViewsQuery(accessToken);
  const beneficiariesQuery = useBeneficiaryPageQuery(accessToken, { limit: 100 });
  const rulesQuery = useSplitRulesQuery(accessToken);
  if (!enabled) {
    return {
      wallets: [],
      beneficiaries: [],
      hiddenWallets: 0,
      hiddenBeneficiaries: 0,
      isLoading: false,
    };
  }

  const taken = new Set((rulesQuery.data?.data ?? []).map((rule) => rule.destinationId));
  const allWallets = walletsQuery.data ?? [];
  const allBeneficiaries = beneficiariesQuery.data?.items ?? [];
  const wallets = allWallets
    .filter((wallet) => !taken.has(wallet.id))
    .map((wallet) => ({
      value: wallet.id,
      name: wallet.name,
      label: `${wallet.name} (current bal: ${formatKobo(wallet.balance)})`,
    }));
  const beneficiaries = allBeneficiaries
    .filter((beneficiary) => !taken.has(beneficiary.id))
    .map((beneficiary) => ({
      value: beneficiary.id,
      name: beneficiary.accountName,
      label: [beneficiary.accountName, beneficiary.bankName, beneficiary.maskedAccountNumber]
        .filter(Boolean)
        .join(' · '),
    }));

  return {
    wallets,
    beneficiaries,
    hiddenWallets: allWallets.length - wallets.length,
    hiddenBeneficiaries: allBeneficiaries.length - beneficiaries.length,
    isLoading: walletsQuery.isPending || beneficiariesQuery.isPending || rulesQuery.isPending,
  };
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

const WalletGlyph = () => (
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

const PeopleGlyph = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="9" cy="7" r="3" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M3 19c0-3.3 2.7-6 6-6s6 2.7 6 6zM14.5 19c0-2-.6-3.6-1.6-4.8A4.5 4.5 0 0 1 21.5 17v2z" />
  </svg>
);
