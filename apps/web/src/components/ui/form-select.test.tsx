// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FormSelect } from './form-select';

afterEach(cleanup);

const COUNTRIES = [
  { value: 'NG', label: 'Nigeria' },
  { value: 'GH', label: 'Ghana' },
  { value: 'CI', label: "Côte d'Ivoire" },
  { value: 'KE', label: 'Kenya' },
];

function RegisteredForm({ onSubmit }: { onSubmit: (values: { country: string }) => void }) {
  const { register, handleSubmit, reset } = useForm<{ country: string }>({
    defaultValues: { country: 'GH' },
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <FormSelect label="Country" options={COUNTRIES} {...register('country')} />
      <button type="button" onClick={() => reset({ country: 'KE' })}>
        Reset
      </button>
      <button type="submit">Save</button>
    </form>
  );
}

function ControlledField() {
  const [value, setValue] = useState('NG');
  return (
    <>
      <FormSelect
        label="Country"
        options={COUNTRIES}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <output>{value}</output>
    </>
  );
}

describe('FormSelect (searchable)', () => {
  it('filters options by typed text, ignoring case and accents', async () => {
    const user = userEvent.setup();
    render(<ControlledField />);
    await user.click(screen.getByRole('combobox', { name: 'Country' }));
    expect(screen.getAllByRole('option')).toHaveLength(4);

    await user.type(screen.getByRole('combobox'), 'COTE');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(["Côte d'Ivoire"]);

    await user.clear(screen.getByRole('combobox'));
    await user.type(screen.getByRole('combobox'), 'zzz');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No matches for “zzz”')).toBeDefined();
  });

  it('updates a controlled value by click and by keyboard', async () => {
    const user = userEvent.setup();
    render(<ControlledField />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveProperty('value', 'Nigeria');

    await user.click(input);
    await user.click(screen.getByRole('option', { name: 'Kenya' }));
    expect(document.querySelector('output')?.textContent).toBe('KE');
    expect(input).toHaveProperty('value', 'Kenya');

    await user.type(input, 'gha{Enter}');
    expect(document.querySelector('output')?.textContent).toBe('GH');
    expect(input).toHaveProperty('value', 'Ghana');
  });

  it('works with react-hook-form register(): default, change, reset and submit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<RegisteredForm onSubmit={onSubmit} />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveProperty('value', 'Ghana');

    await user.click(input);
    await user.type(input, 'nig');
    await user.keyboard('{Enter}');
    expect(input).toHaveProperty('value', 'Nigeria');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenLastCalledWith({ country: 'NG' }, expect.anything());

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(input).toHaveProperty('value', 'Kenya');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenLastCalledWith({ country: 'KE' }, expect.anything());
  });

  it('Escape closes the list without bubbling to a surrounding dialog', async () => {
    const user = userEvent.setup();
    const onDocumentKeyDown = vi.fn();
    document.addEventListener('keydown', onDocumentKeyDown);
    render(<ControlledField />);

    await user.click(screen.getByRole('combobox'));
    expect(screen.getByRole('listbox')).toBeDefined();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onDocumentKeyDown).not.toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }));
    document.removeEventListener('keydown', onDocumentKeyDown);
  });

  it('Enter while choosing does not submit the form', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<RegisteredForm onSubmit={onSubmit} />);
    await user.click(screen.getByRole('combobox'));
    await user.keyboard('{ArrowDown}{Enter}');
    await act(async () => {});
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
