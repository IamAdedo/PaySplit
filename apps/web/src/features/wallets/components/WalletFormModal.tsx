'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { WALLET_CATEGORIES } from '@paysplit/shared';
import { useState, type BaseSyntheticEvent } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { FormSelect } from '@/components/ui/form-select';
import { MoneyInput } from '@/components/ui/money-input';
import { Modal } from '@/features/destinations/components/Modal';
import { useAccessToken } from '@/lib/use-access-token';
import { formatNairaInput, koboToNaira, nairaToKobo, parseNaira } from '@/lib/money';
import type { WalletSummary } from '@/lib/api';

import { useCreateWalletMutation, useUpdateWalletMutation } from '../wallets.queries';
import { capitalize, type WalletView } from '../wallets.types';

const CATEGORY_OPTIONS = WALLET_CATEGORIES.map((category) => ({
  value: category,
  label: capitalize(category),
}));

const walletSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Wallet name is required')
      .max(50, 'Keep it under 50 characters'),
    category: z.enum(WALLET_CATEGORIES),
    targetAmount: z.string(),
    noTarget: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (!values.noTarget && !((parseNaira(values.targetAmount) ?? 0) > 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['targetAmount'],
        message: 'Enter a target or tick "No Targeted Amount"',
      });
    }
  });

type WalletFormValues = z.infer<typeof walletSchema>;

interface WalletFormModalProps {
  /** Present = "Edit Wallet"; absent = "Create New Wallet". */
  wallet?: WalletView;
  onClose: () => void;
  /** After create. `createRule` = the user pressed "Create Rule" rather than "Save". */
  onCreated?: (wallet: WalletSummary, options: { createRule: boolean }) => void;
  /** Edit mode only: shows "Delete wallet" in the footer. */
  onRequestDelete?: () => void;
}

export function WalletFormModal({
  wallet,
  onClose,
  onCreated,
  onRequestDelete,
}: WalletFormModalProps) {
  const accessToken = useAccessToken();
  const isEdit = Boolean(wallet);
  const createWallet = useCreateWalletMutation(accessToken);
  const updateWallet = useUpdateWalletMutation(accessToken);
  const mutation = isEdit ? updateWallet : createWallet;
  const [submitIntent, setSubmitIntent] = useState<'save' | 'rule'>('save');

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<WalletFormValues>({
    resolver: zodResolver(walletSchema),
    defaultValues: {
      name: wallet?.name ?? '',
      category: (wallet?.category as (typeof WALLET_CATEGORIES)[number]) ?? WALLET_CATEGORIES[0],
      targetAmount: wallet?.targetAmount
        ? formatNairaInput(String(koboToNaira(wallet.targetAmount)))
        : '',
      noTarget: wallet ? wallet.targetAmount === null : false,
    },
  });

  const [noTarget] = useWatch({ control, name: ['noTarget'] });

  const onSubmit = (values: WalletFormValues, event?: BaseSyntheticEvent) => {
    // Which footer button submitted: "Create Rule" continues to the split-rule form.
    const submitter = (event?.nativeEvent as SubmitEvent | undefined)?.submitter;
    const createRule = submitter?.getAttribute('data-intent') === 'rule';
    const dto = {
      name: values.name,
      category: values.category,
      // Our API's update schema cannot clear a target (null is rejected), so
      // "No Targeted Amount" in edit mode leaves the stored target untouched.
      ...(values.noTarget ? {} : { targetKobo: nairaToKobo(parseNaira(values.targetAmount) ?? 0) }),
    };

    if (wallet) {
      updateWallet.mutate({ id: wallet.id, ...dto }, { onSuccess: onClose });
      return;
    }
    createWallet.mutate(dto, {
      onSuccess: (response) => onCreated?.(response.data, { createRule }),
    });
  };

  return (
    <Modal
      title={isEdit ? 'Edit Wallet' : 'Create New Wallet'}
      onClose={onClose}
      isBusy={mutation.isPending}
      footer={
        isEdit ? (
          <>
            {onRequestDelete && (
              <Button
                type="button"
                variant="secondary"
                fullWidth
                onClick={onRequestDelete}
                disabled={mutation.isPending}
                className="text-danger hover:bg-danger-soft"
              >
                Delete Wallet
              </Button>
            )}
            <Button type="submit" form="wallet-form" fullWidth isLoading={mutation.isPending}>
              Save Changes
            </Button>
          </>
        ) : (
          <>
            <Button
              type="submit"
              form="wallet-form"
              variant="secondary"
              fullWidth
              data-intent="save"
              onClick={() => setSubmitIntent('save')}
              isLoading={mutation.isPending && submitIntent === 'save'}
              disabled={mutation.isPending}
            >
              Save
            </Button>
            <Button
              type="submit"
              form="wallet-form"
              fullWidth
              data-intent="rule"
              onClick={() => setSubmitIntent('rule')}
              isLoading={mutation.isPending && submitIntent === 'rule'}
              disabled={mutation.isPending}
            >
              Create Rule
            </Button>
          </>
        )
      }
    >
      <form id="wallet-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <FormAlert
          error={mutation.error}
          fallback={isEdit ? 'Unable to update the wallet.' : 'Unable to create the wallet.'}
        />

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormInput
            label="Wallet Name *"
            placeholder="e.g Children school fees"
            maxLength={50}
            autoFocus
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

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="space-y-2.5">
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
            <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-[15px] text-ink-label">
              <input
                type="checkbox"
                className="h-4.5 w-4.5 rounded border-border accent-brand"
                {...register('noTarget')}
              />
              No Targeted Amount
            </label>
          </div>
          {/* The reference picks an accent colour; our API has no colour field, so the
              card accent is derived from the category instead. */}
        </div>
      </form>
    </Modal>
  );
}
