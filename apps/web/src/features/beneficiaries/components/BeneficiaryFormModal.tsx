'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { BENEFICIARY_CATEGORIES } from '@paysplit/shared';
import type { BaseSyntheticEvent } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { FormSelect } from '@/components/ui/form-select';
import { Modal } from '@/features/destinations/components/Modal';
import { capitalize } from '@/features/wallets/wallets.types';
import type { BeneficiarySummary } from '@/lib/api';
import { useAccessToken } from '@/lib/use-access-token';

import {
  useBanksQuery,
  useCreateBeneficiaryMutation,
  useUpdateBeneficiaryMutation,
} from '../beneficiaries.queries';
import type { BeneficiaryView } from '../beneficiaries.types';

const CATEGORY_OPTIONS = BENEFICIARY_CATEGORIES.map((category) => ({
  value: category,
  label: capitalize(category),
}));

const makeSchema = (isEdit: boolean) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, 'Beneficiary name is required')
        .max(50, 'Keep it under 50 characters'),
      bankCode: z.string(),
      accountNumber: z.string(),
      category: z.enum(BENEFICIARY_CATEGORIES),
      narration: z.string().trim().max(100, 'Keep it under 100 characters'),
    })
    .superRefine((values, ctx) => {
      if (isEdit) return;
      if (!values.bankCode) {
        ctx.addIssue({ code: 'custom', path: ['bankCode'], message: 'Choose a bank' });
      }
      if (!/^\d{10}$/.test(values.accountNumber)) {
        ctx.addIssue({
          code: 'custom',
          path: ['accountNumber'],
          message: 'Enter the 10-digit account number',
        });
      }
    });

type FormValues = z.infer<ReturnType<typeof makeSchema>>;

interface BeneficiaryFormModalProps {
  /** Present = edit (category, narration, name); absent = "Add Recipient/Beneficiary". */
  beneficiary?: BeneficiaryView;
  onClose: () => void;
  /** After create. `createRule` = the user pressed "Create Rule" rather than "Save". */
  onCreated?: (beneficiary: BeneficiarySummary, options: { createRule: boolean }) => void;
}

export function BeneficiaryFormModal({
  beneficiary,
  onClose,
  onCreated,
}: BeneficiaryFormModalProps) {
  const accessToken = useAccessToken();
  const isEdit = Boolean(beneficiary);
  const banksQuery = useBanksQuery();
  const createBeneficiary = useCreateBeneficiaryMutation(accessToken);
  const updateBeneficiary = useUpdateBeneficiaryMutation(accessToken);
  const mutation = isEdit ? updateBeneficiary : createBeneficiary;

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(makeSchema(isEdit)),
    defaultValues: {
      name: beneficiary?.name ?? '',
      bankCode: beneficiary?.bankCode ?? '',
      accountNumber: '',
      category:
        (beneficiary?.category as (typeof BENEFICIARY_CATEGORIES)[number]) ??
        BENEFICIARY_CATEGORIES[0],
      narration: beneficiary?.narration ?? '',
    },
  });

  const onSubmit = (values: FormValues, event?: BaseSyntheticEvent) => {
    // Which footer button submitted: "Create Rule" continues to the split-rule form.
    const submitter = (event?.nativeEvent as SubmitEvent | undefined)?.submitter;
    const createRule = submitter?.getAttribute('data-intent') === 'rule';

    if (beneficiary) {
      updateBeneficiary.mutate(
        {
          id: beneficiary.id,
          name: values.name,
          category: values.category,
          narration: values.narration || null,
        },
        { onSuccess: onClose },
      );
      return;
    }

    createBeneficiary.mutate(
      {
        name: values.name,
        category: values.category,
        bankCode: values.bankCode,
        accountNumber: values.accountNumber,
        ...(values.narration ? { narration: values.narration } : {}),
      },
      { onSuccess: (response) => onCreated?.(response.data, { createRule }) },
    );
  };

  return (
    <Modal
      title={isEdit ? 'Edit Beneficiary' : 'Add Recipient/Beneficiary'}
      onClose={onClose}
      isBusy={mutation.isPending}
      footer={
        isEdit ? (
          <>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={onClose}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" form="beneficiary-form" fullWidth isLoading={mutation.isPending}>
              Save Changes
            </Button>
          </>
        ) : (
          <>
            <Button
              type="submit"
              form="beneficiary-form"
              variant="secondary"
              fullWidth
              data-intent="save"
              disabled={mutation.isPending}
            >
              Save
            </Button>
            <Button
              type="submit"
              form="beneficiary-form"
              fullWidth
              data-intent="rule"
              disabled={mutation.isPending}
            >
              Create Rule
            </Button>
          </>
        )
      }
    >
      <form
        id="beneficiary-form"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="space-y-5"
      >
        <FormAlert
          error={mutation.error ?? banksQuery.error}
          fallback={isEdit ? 'Unable to update the beneficiary.' : 'Unable to add the beneficiary.'}
        />

        {beneficiary ? (
          <div className="rounded-xl border border-border-subtle bg-surface-subtle px-4 py-3">
            <p className="text-[15px] font-medium text-ink">{beneficiary.accountName}</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              {[beneficiary.bankName, beneficiary.maskedAccountNumber].filter(Boolean).join(' · ')}
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Bank details can't be changed here. To pay a different account, add a new beneficiary.
            </p>
          </div>
        ) : (
          <FormSelect
            label="Bank Name *"
            placeholder={banksQuery.isPending ? 'Loading banks…' : 'e.g Access bank'}
            options={(banksQuery.data?.data ?? []).map((bank) => ({
              value: bank.code,
              label: bank.name,
            }))}
            error={errors.bankCode?.message}
            {...register('bankCode')}
          />
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormInput
            label="Beneficiary Name *"
            placeholder="e.g Mum"
            maxLength={50}
            error={errors.name?.message}
            {...register('name')}
          />
          {!isEdit && (
            <Controller
              control={control}
              name="accountNumber"
              render={({ field }) => (
                <FormInput
                  label="Account Number (10 Digits)"
                  placeholder="e.g 1234567898"
                  inputMode="numeric"
                  autoComplete="off"
                  error={errors.accountNumber?.message}
                  {...field}
                  onChange={(event) =>
                    field.onChange(event.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                />
              )}
            />
          )}
          <FormSelect
            label="Select Category"
            placeholder="Select category"
            options={CATEGORY_OPTIONS}
            error={errors.category?.message}
            {...register('category')}
          />
        </div>

        <FormInput
          label="Payment Narration / Reference Note (optional)"
          placeholder="e.g., payment for rent"
          maxLength={100}
          error={errors.narration?.message}
          {...register('narration')}
        />
        {/* The account holder's name is resolved by our API when the beneficiary is saved,
            and beneficiaries have no pause/resume state, so neither control is ported. */}
      </form>
    </Modal>
  );
}
