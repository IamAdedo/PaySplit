import {
  forwardRef,
  useCallback,
  useId,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { assignRef } from '@/lib/assign-ref';
import { Combobox, type SelectOption } from './combobox';

export type { SelectOption } from './combobox';

interface FormSelectProps extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'value' | 'defaultValue'
> {
  label: string;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  hint?: string;
  /** Rendered inside the field, before the text (e.g. a colour swatch). */
  leading?: ReactNode;
  value?: string;
  defaultValue?: string;
}

// Client-only: this module is also evaluated during server prerendering, where the DOM is absent.
const setNativeSelectValue =
  typeof HTMLSelectElement === 'undefined'
    ? undefined
    : Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;

/**
 * Labelled, searchable dropdown.
 *
 * The visible control is a Combobox; a hidden native <select> keeps the old contract, so
 * `{...register('field')}` (uncontrolled, ref-based) and `value` + `onChange` (controlled)
 * both work unchanged: choosing an option sets the select's value and fires a real `change`
 * event, and react-hook-form's `reset`, `setValue` and focus-on-error keep working through
 * the forwarded ref.
 */
export const FormSelect = forwardRef<HTMLSelectElement, FormSelectProps>(
  (
    {
      label,
      options,
      placeholder,
      error,
      hint,
      leading,
      className,
      id,
      value,
      defaultValue,
      disabled,
      onFocus,
      ...selectProps
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const messageId = `${inputId}-message`;
    const selectRef = useRef<HTMLSelectElement | null>(null);
    const comboboxRef = useRef<HTMLInputElement | null>(null);

    const setSelectRef = useCallback(
      (element: HTMLSelectElement | null) => {
        selectRef.current = element;
        assignRef(ref, element);
      },
      [ref],
    );

    // Uncontrolled fields keep their value in the native select (react-hook-form writes it
    // there directly), so read it from the DOM on every render and on every change event.
    const subscribe = useCallback((notify: () => void) => {
      const select = selectRef.current;
      select?.addEventListener('change', notify);
      return () => select?.removeEventListener('change', notify);
    }, []);
    const domValue = useSyncExternalStore(
      subscribe,
      () => selectRef.current?.value ?? defaultValue ?? '',
    );
    const currentValue = value ?? domValue;

    const commit = (next: string) => {
      const select = selectRef.current;
      if (!select || !setNativeSelectValue) return;
      setNativeSelectValue.call(select, next);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };

    return (
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-sm font-medium text-ink-label">
          {label}
        </label>
        <Combobox
          id={inputId}
          inputRef={comboboxRef}
          options={options}
          value={currentValue}
          onValueChange={commit}
          placeholder={placeholder}
          disabled={disabled}
          invalid={Boolean(error)}
          aria-describedby={error || hint ? messageId : undefined}
          leading={leading}
          className={className}
          // react-hook-form's onBlur (touched state, mode: 'onBlur') listens on the select.
          onBlur={() =>
            selectRef.current?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
          }
        />
        <select
          ref={setSelectRef}
          value={value}
          defaultValue={value === undefined ? defaultValue : undefined}
          disabled={disabled}
          aria-hidden="true"
          tabIndex={-1}
          className="sr-only"
          // Focus requests (e.g. react-hook-form focusing the first invalid field) go to the visible control.
          onFocus={(e) => {
            onFocus?.(e);
            comboboxRef.current?.focus();
          }}
          {...selectProps}
        >
          <option value="" />
          {options.map((option, index) => (
            <option key={`${option.value}-${index}`} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {error ? (
          <p id={messageId} className="text-xs font-medium text-danger">
            {error}
          </p>
        ) : hint ? (
          <p id={messageId} className="text-xs text-ink-muted">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

FormSelect.displayName = 'FormSelect';
