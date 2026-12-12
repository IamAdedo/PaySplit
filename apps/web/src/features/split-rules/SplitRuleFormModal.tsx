'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { FormSelect } from '@/components/ui/form-select';
import { MoneyInput } from '@/components/ui/money-input';
import { Modal } from '@/features/destinations/components/Modal';
import { formatNairaInput, koboToNaira, nairaToKobo, parseNaira } from '@/lib/money';
import { useAccessToken } from '@/lib/use-access-token';
import { cn } from '@/lib/utils';

import { useCreateSplitRuleMutation, useUpdateSplitRuleMutation } from './split-rules.queries';
import type { LinkedRule } from './split-rule.types';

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
  })
  .superRefine((values, ctx) => {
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
  type: 'wallet' | 'beneficiary';
  id: string;
  name: string;
  /** e.g. "Current bal: ₦220,000" or "Zenith Bank PLC · *****4857" */
  detail?: string;
}

interface SplitRuleFormModalProps {
  /** The wallet or beneficiary this rule pays into. */
  destination: RuleDestination;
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
      name: rule?.name ?? destination.name,
      priority: String(rule?.priority ?? 1),
      method: rule?.method ?? 'percentage',
      value: rule ? ruleToValue(rule) : '',
    },
  });

  const method = useWatch({ control, name: 'method' });

  const setMethod = (next: 'fixed' | 'percentage') => {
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
    createRule.mutate(
      {
        name: values.name,
        destinationType: destination.type,
        destinationId: destination.id,
        kind,
        value,
        priority: Number(values.priority),
      },
      done,
    );
  };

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
        <FormAlert error={mutation.error} fallback="Unable to save the split rule." />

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
