'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { FormSelect } from '@/components/ui/form-select';
import { MoneyInput } from '@/components/ui/money-input';
import { formatNairaInput, koboToNaira, nairaToKobo, parseNaira } from '@/lib/money';

import { useIncomeQuery, useUpsertIncomeMutation } from '../setup.queries';
import type { Income } from '../setup.types';
import { PAYDAY_OPTIONS } from './payday';
import { StepFooter, StepHeading } from './StepFooter';

const incomeSchema = z.object({
  employerName: z
    .string()
    .trim()
    .min(1, 'Employer is required')
    .max(120, 'Keep it under 120 characters'),
  monthlyAmount: z.string().refine((v) => (parseNaira(v) ?? 0) > 0, 'Enter your monthly salary'),
  paydayDay: z.string().min(1, 'Choose your payday'),
});

type IncomeFormValues = z.infer<typeof incomeSchema>;

const toFormValues = (income: Income | null | undefined): IncomeFormValues => ({
  employerName: income?.employerName ?? '',
  monthlyAmount:
    income && income.monthlyAmount > 0
      ? formatNairaInput(String(koboToNaira(income.monthlyAmount)))
      : '',
  paydayDay: income && income.paydayDay > 0 ? String(income.paydayDay) : '',
});

interface IncomeStepProps {
  accessToken: string;
  onNext: () => void;
  onSkip: () => void;
}

export function IncomeStep(props: IncomeStepProps) {
  const incomeQuery = useIncomeQuery(props.accessToken);

  if (incomeQuery.isPending) {
    return (
      <div className="flex h-56 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-3 border-brand border-t-transparent" />
      </div>
    );
  }

  // A failed load still lets the user fill the form from scratch.
  return <IncomeForm {...props} initialValues={toFormValues(incomeQuery.data)} />;
}

function IncomeForm({
  accessToken,
  onNext,
  onSkip,
  initialValues,
}: IncomeStepProps & { initialValues: IncomeFormValues }) {
  const saveIncome = useUpsertIncomeMutation(accessToken);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<IncomeFormValues>({
    resolver: zodResolver(incomeSchema),
    defaultValues: initialValues,
  });

  const onSubmit = (values: IncomeFormValues) => {
    saveIncome.mutate(
      {
        employerName: values.employerName,
        monthlyAmount: nairaToKobo(parseNaira(values.monthlyAmount) ?? 0),
        paydayDay: Number(values.paydayDay),
      },
      { onSuccess: onNext },
    );
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <StepHeading>Salary Income Source</StepHeading>
      <div className="space-y-4">
        <FormAlert error={saveIncome.error} fallback="Unable to save your income." />

        <FormInput
          label="Employer"
          placeholder="e.g Talent Nation"
          maxLength={120}
          error={errors.employerName?.message}
          {...register('employerName')}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Controller
            control={control}
            name="monthlyAmount"
            render={({ field }) => (
              <MoneyInput
                label="Monthly Salary Amount"
                placeholder="e.g ₦850,000"
                error={errors.monthlyAmount?.message}
                {...field}
              />
            )}
          />
          <FormSelect
            label="Expected Payday Day of Month"
            placeholder="Select day"
            options={PAYDAY_OPTIONS}
            error={errors.paydayDay?.message}
            {...register('paydayDay')}
          />
        </div>
      </div>

      <StepFooter>
        <Button
          type="button"
          variant="secondary"
          fullWidth
          onClick={onSkip}
          disabled={saveIncome.isPending}
        >
          Skip
        </Button>
        <Button type="submit" fullWidth isLoading={saveIncome.isPending}>
          Next
        </Button>
      </StepFooter>
    </form>
  );
}
