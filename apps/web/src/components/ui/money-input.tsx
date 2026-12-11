import { forwardRef, type ComponentProps } from 'react';

import { formatNairaInput } from '@/lib/money';

import { FormInput } from './form-input';

type MoneyInputProps = Omit<ComponentProps<typeof FormInput>, 'value' | 'onChange' | 'type'> & {
  /** Formatted naira text, e.g. "₦850,000". Parse with parseNaira() on submit. */
  value: string;
  onChange: (value: string) => void;
};

/** Naira text field that formats as you type ("850000" → "₦850,000"). */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(
  ({ value, onChange, ...props }, ref) => (
    <FormInput
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(formatNairaInput(e.target.value))}
      {...props}
    />
  ),
);

MoneyInput.displayName = 'MoneyInput';
