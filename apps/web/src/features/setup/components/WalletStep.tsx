'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { WALLET_CATEGORIES } from '@paysplit/shared';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { FormSelect } from '@/components/ui/form-select';
import { MoneyInput } from '@/components/ui/money-input';
import { api } from '@/lib/api';
import type { WalletSummary } from '@/lib/api';
import { nairaToKobo, parseNaira } from '@/lib/money';

import { StepFooter, StepHeading } from './StepFooter';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Our Wallet model has no accent colour field, so this choice is visual only.
const ACCENT_COLORS = [
  'green',
  'orange',
  'purple',
  'blue',
  'red',
  'yellow',
  'teal',
  'pink',
] as const;
type AccentColor = (typeof ACCENT_COLORS)[number];
const ACCENT_COLOR_HEX: Record<AccentColor, string> = {
  green: '#4CAF50',
  orange: '#F79009',
  purple: '#7A5AF8',
  blue: '#26A4FF',
  red: '#F04438',
  yellow: '#FDB022',
  teal: '#15B79E',
  pink: '#EE46BC',
};

const ACCENT_OPTIONS = ACCENT_COLORS.map((color) => ({ value: color, label: capitalize(color) }));
const CATEGORY_OPTIONS = WALLET_CATEGORIES.map((category) => ({
  value: category,
  label: capitalize(category),
}));

/** An empty name is allowed here; onSubmit decides whether that means "skip" or "required". */
const walletSchema = z
  .object({
    name: z.string().trim().max(50, 'Keep it under 50 characters'),
    category: z.string(),
    accentColor: z.enum(ACCENT_COLORS),
    targetAmount: z.string(),
    noTarget: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!v.name) return;
    if (!v.category)
      ctx.addIssue({ code: 'custom', path: ['category'], message: 'Choose a category' });
    if (!v.noTarget && !((parseNaira(v.targetAmount) ?? 0) > 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['targetAmount'],
        message: 'Enter a target or tick "No Targeted Amount"',
      });
    }
  });

type WalletFormValues = z.infer<typeof walletSchema>;

interface WalletStepProps {
  accessToken: string;
  onBack: () => void;
  onNext: (createdWallet?: WalletSummary) => void;
}

export function WalletStep({ accessToken, onBack, onNext }: WalletStepProps) {
  const queryClient = useQueryClient();
  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api.wallets(accessToken),
    enabled: accessToken !== '',
  });
  const createWallet = useMutation({
    mutationFn: (body: { name: string; category: string; targetKobo?: number }) =>
      api.createWallet(accessToken, body).then((response) => response.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wallets'] }),
  });
  const existingWallets = walletsQuery.data?.data ?? [];

  const {
    register,
    control,
    handleSubmit,
    setError,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<WalletFormValues>({
    resolver: zodResolver(walletSchema),
    defaultValues: {
      name: '',
      category: '',
      accentColor: 'green',
      targetAmount: '',
      noTarget: false,
    },
  });

  const [accentColor, noTarget] = useWatch({ control, name: ['accentColor', 'noTarget'] });

  // Preselect the first category (savings) on mount.
  const firstCategory = CATEGORY_OPTIONS[0]?.value;
  useEffect(() => {
    if (firstCategory && !getValues('category')) setValue('category', firstCategory);
  }, [firstCategory, getValues, setValue]);

  const onSubmit = (values: WalletFormValues) => {
    // Already has a wallet and left the form empty: move on instead of creating a duplicate.
    if (!values.name) {
      if (existingWallets.length > 0) return onNext();
      return setError('name', { message: 'Wallet name is required' });
    }
    createWallet.mutate(
      {
        name: values.name,
        category: values.category,
        ...(values.noTarget
          ? {}
          : { targetKobo: nairaToKobo(parseNaira(values.targetAmount) ?? 0) }),
      },
      { onSuccess: (wallet) => onNext(wallet) },
    );
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <StepHeading>Create First Wallet</StepHeading>
      <div className="space-y-4">
        <FormAlert
          error={createWallet.error ?? walletsQuery.error}
          fallback="Unable to create the wallet."
        />
        {existingWallets.length > 0 && (
          <p className="rounded-xl bg-brand-tint px-3.5 py-2.5 text-sm text-[#026AA2] dark:text-brand-light">
            You already have {existingWallets.length} wallet{existingWallets.length > 1 ? 's' : ''}.
            Add another, or leave the name empty and press Next.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInput
            label="Wallet Name *"
            placeholder="e.g Children school fees"
            maxLength={50}
            error={errors.name?.message}
            {...register('name')}
          />
          <FormSelect
            label="Select Category"
            placeholder="Select category"
            options={CATEGORY_OPTIONS}
            error={errors.category?.message}
            {...register('category')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Controller
              control={control}
              name="targetAmount"
              render={({ field }) => (
                <MoneyInput
                  label="Budget Target Amount (₦)"
                  placeholder="e.g ₦1,500,000"
                  disabled={noTarget}
                  error={errors.targetAmount?.message}
                  {...field}
                />
              )}
            />
            <label className="inline-flex cursor-pointer select-none items-center gap-2 text-sm text-ink-label">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border text-brand focus:ring-brand"
                {...register('noTarget')}
              />
              No Targeted Amount
            </label>
          </div>
          <FormSelect
            label="Accent Color"
            options={ACCENT_OPTIONS}
            leading={
              <span
                className="block h-6 w-6 rounded-full"
                style={{ backgroundColor: ACCENT_COLOR_HEX[accentColor as AccentColor] }}
              />
            }
            {...register('accentColor')}
          />
        </div>
      </div>

      <StepFooter>
        <Button
          type="button"
          variant="secondary"
          fullWidth
          onClick={onBack}
          disabled={createWallet.isPending}
        >
          Go Back
        </Button>
        <Button type="submit" fullWidth isLoading={createWallet.isPending}>
          Next
        </Button>
      </StepFooter>
    </form>
  );
}
