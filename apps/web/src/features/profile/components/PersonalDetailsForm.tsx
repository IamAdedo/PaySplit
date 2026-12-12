import { useState, type FormEvent } from 'react';

import { Combobox } from '@/components/ui/combobox';
import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { ApiError } from '@/lib/api';

import { useUpdateProfileMutation } from '../profile.queries';
import type { DialCountry } from '../profile.types';
import { fieldMessageId } from '../profile-format';
import { PrefixedField, SaveBar, SettingsSection, bareInputClass } from './profile-ui';

const FALLBACK_DIAL_CODE = '+234';

const isApiError = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status;

/** "+2348031234567" → { dialCode: "+234", local: "8031234567" }, matching the longest known dial code. */
function splitPhone(phone: string | undefined, countries: DialCountry[], defaultDialCode: string) {
  const value = (phone ?? '').replace(/\s/g, '');
  if (value.startsWith('+')) {
    const match = [...countries]
      .sort((a, b) => b.dialCode.length - a.dialCode.length)
      .find((c) => value.startsWith(c.dialCode));
    if (match) return { dialCode: match.dialCode, local: value.slice(match.dialCode.length) };
  }
  return { dialCode: defaultDialCode, local: value };
}

/** Local digits with any trunk "0" dropped, joined to the dial code: "+234" + "0803…" → "+234803…". */
const joinPhone = (dialCode: string, local: string) => {
  const digits = local.replace(/\D/g, '').replace(/^0+/, '');
  return digits ? `${dialCode}${digits}` : '';
};

interface PersonalDetailsFormProps {
  accessToken: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  countryCode?: string;
  namesLocked: boolean;
  countries: DialCountry[];
}

export function PersonalDetailsForm(props: PersonalDetailsFormProps) {
  const { email, namesLocked, countries } = props;
  const defaultDialCode =
    countries.find((c) => c.code === props.countryCode)?.dialCode ??
    countries[0]?.dialCode ??
    FALLBACK_DIAL_CODE;
  const initialPhone = splitPhone(props.phoneNumber, countries, defaultDialCode);
  const initial = { firstName: props.firstName, lastName: props.lastName, ...initialPhone };

  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<'firstName' | 'lastName' | 'phone', string>>>(
    {},
  );
  const update = useUpdateProfileMutation(props.accessToken);

  const set = (field: keyof typeof values) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    update.reset();
  };

  const newPhone = joinPhone(values.dialCode, values.local);
  const phoneChanged = newPhone !== joinPhone(initial.dialCode, initial.local);
  // Our API has no name-update endpoint (names come from KYC), so only the phone is dirty.
  const isDirty = phoneChanged;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!namesLocked) {
      if (!values.firstName.trim()) next.firstName = 'First name is required';
      if (!values.lastName.trim()) next.lastName = 'Last name is required';
    }
    if (phoneChanged && newPhone.replace(/\D/g, '').length < 8)
      next.phone = 'Enter a valid phone number';
    setErrors(next);
    if (Object.keys(next).length) return;

    update.mutate({ ...(phoneChanged ? { phone: newPhone } : {}) });
  };

  const serverError = update.error;
  const nameLockedError = isApiError(serverError, 409);
  const phoneError =
    errors.phone ?? (isApiError(serverError, 422) ? 'Enter a valid phone number' : undefined);

  return (
    <SettingsSection title="Personal details">
      <form onSubmit={submit} noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInput
            label="First name"
            value={values.firstName}
            onChange={(e) => set('firstName')(e.target.value)}
            disabled={namesLocked}
            error={errors.firstName}
            autoComplete="given-name"
          />
          <FormInput
            label="Last name"
            value={values.lastName}
            onChange={(e) => set('lastName')(e.target.value)}
            disabled={namesLocked}
            error={errors.lastName}
            autoComplete="family-name"
          />
          <FormInput label="Email address" type="email" value={email} disabled readOnly />
          <PrefixedField
            label="Phone Number"
            htmlFor="profile-phone"
            error={phoneError}
            prefix={
              <Combobox
                variant="bare"
                aria-label="Country dialling code"
                className="w-[92px]"
                menuMinWidth={280}
                value={values.dialCode}
                onValueChange={set('dialCode')}
                options={(countries.length
                  ? countries
                  : [{ code: 'NG', name: 'Nigeria', dialCode: FALLBACK_DIAL_CODE }]
                ).map((c) => ({
                  value: c.dialCode,
                  label: `${c.name} (${c.dialCode})`,
                  display: c.dialCode,
                  keywords: c.code,
                }))}
              />
            }
          >
            <input
              id="profile-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="803 456 7890"
              value={values.local}
              onChange={(e) => set('local')(e.target.value)}
              aria-invalid={Boolean(phoneError)}
              aria-describedby={fieldMessageId('profile-phone')}
              className={bareInputClass}
            />
          </PrefixedField>
        </div>
        {namesLocked && (
          <p className="mt-3 text-sm text-ink-muted">
            Your name matches your verified ID, so it can&apos;t be changed here.
          </p>
        )}
        {!phoneError && (
          <FormAlert
            error={
              nameLockedError
                ? new Error('Your name is locked because your identity is verified.')
                : serverError
            }
            fallback="Couldn't save your details."
            className="mt-4"
          />
        )}
        <SaveBar
          isDirty={isDirty}
          isSaving={update.isPending}
          saved={update.isSuccess}
          onReset={() => {
            setValues(initial);
            setErrors({});
            update.reset();
          }}
        />
      </form>
    </SettingsSection>
  );
}
