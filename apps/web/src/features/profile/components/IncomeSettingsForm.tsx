import { useState, type FormEvent } from 'react';

import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { FormSelect } from '@/components/ui/form-select';
import { formatNairaInput, koboToNaira, nairaToKobo, parseNaira } from '@/lib/money';

import { PAYDAY_OPTIONS } from '@/features/setup/components/payday';
import { useUpsertIncomeMutation } from '@/features/setup/setup.queries';
import type { Income } from '@/features/setup/setup.types';

import { fieldMessageId } from '../profile-format';
import { PrefixedField, SaveBar, SettingsSection, bareInputClass } from './profile-ui';

type Values = { employerName: string; monthlyAmount: string; paydayDay: string };

const toValues = (income: Income | null | undefined): Values => ({
  employerName: income?.employerName ?? '',
  monthlyAmount:
    income && income.monthlyAmount > 0
      ? formatNairaInput(String(koboToNaira(income.monthlyAmount)))
      : '',
  paydayDay: income && income.paydayDay > 0 ? String(income.paydayDay) : '',
});

/**
 * Salary Income Source. Our API only stores the expected salary day on /settings;
 * setup.api keeps the employer and amount as a local draft (see its comment).
 */
export function IncomeSettingsForm({
  accessToken,
  income,
}: {
  accessToken: string;
  income: Income | null | undefined;
}) {
  const initial = toValues(income);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const save = useUpsertIncomeMutation(accessToken);

  const set = (field: keyof Values) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    save.reset();
  };

  const isDirty =
    values.employerName.trim() !== initial.employerName ||
    parseNaira(values.monthlyAmount) !== parseNaira(initial.monthlyAmount) ||
    values.paydayDay !== initial.paydayDay;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const amount = parseNaira(values.monthlyAmount) ?? 0;
    const next: typeof errors = {};
    if (!values.employerName.trim()) next.employerName = 'Employer is required';
    if (amount <= 0) next.monthlyAmount = 'Enter your monthly salary';
    if (!values.paydayDay) next.paydayDay = 'Choose your payday';
    setErrors(next);
    if (Object.keys(next).length) return;
    save.mutate({
      employerName: values.employerName.trim(),
      monthlyAmount: nairaToKobo(amount),
      paydayDay: Number(values.paydayDay),
    });
  };

  return (
    <SettingsSection title="Salary Income Source">
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormInput
          label="Employer"
          placeholder="e.g Talent Nation"
          maxLength={120}
          value={values.employerName}
          onChange={(e) => set('employerName')(e.target.value)}
          error={errors.employerName}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PrefixedField
            label="Monthly Salary Amount"
            htmlFor="profile-salary"
            prefix={<span className="px-3.5">NGN</span>}
            error={errors.monthlyAmount}
          >
            <input
              id="profile-salary"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="₦850,000"
              value={values.monthlyAmount}
              onChange={(e) => set('monthlyAmount')(formatNairaInput(e.target.value))}
              aria-invalid={Boolean(errors.monthlyAmount)}
              aria-describedby={fieldMessageId('profile-salary')}
              className={bareInputClass}
            />
          </PrefixedField>
          <FormSelect
            label="Expected Payday Day of Month"
            placeholder="Select day"
            options={PAYDAY_OPTIONS}
            value={values.paydayDay}
            onChange={(e) => set('paydayDay')(e.target.value)}
            error={errors.paydayDay}
          />
        </div>
        <FormAlert error={save.error} fallback="Couldn't save your income." />
        <SaveBar
          isDirty={isDirty}
          isSaving={save.isPending}
          saved={save.isSuccess}
          onReset={() => {
            setValues(initial);
            setErrors({});
            save.reset();
          }}
        />
      </form>
    </SettingsSection>
  );
}
