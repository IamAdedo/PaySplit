'use client';

import { useState, type FormEvent } from 'react';

import { FormAlert } from '@/components/ui/form-alert';
import { FormInput } from '@/components/ui/form-input';
import { MoneyInput } from '@/components/ui/money-input';
import { formatKoboShort, nairaToKobo, parseNaira } from '@/lib/money';

import { useSimulateCreditMutation } from '../salary-account.queries';

/**
 * Dev/QA tool. The reference faked a salary credit through its backend; our API
 * has no simulation endpoint, so this starts a split run with the entered income
 * (POST /cycles/run-now) - the closest supported behaviour.
 */
export function SimulateCreditForm({ accessToken }: { accessToken: string }) {
  const mutation = useSimulateCreditMutation(accessToken);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [senderName, setSenderName] = useState('Acme Ltd');
  const [narration, setNarration] = useState('');
  const [amountError, setAmountError] = useState<string>();
  const [sentKobo, setSentKobo] = useState<number | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const naira = parseNaira(amount);
    if (!naira || naira <= 0) {
      setAmountError('Enter an amount greater than ₦0');
      return;
    }
    setAmountError(undefined);
    setSentKobo(null);
    const kobo = nairaToKobo(naira);
    // senderName/narration stay in the form for design parity; run-now only takes the amount.
    mutation.mutate(
      {
        amount: kobo,
        senderName: senderName.trim() || undefined,
        narration: narration.trim() || undefined,
      },
      { onSuccess: () => setSentKobo(kobo) },
    );
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-5 w-full rounded-xl border border-dashed border-[#FEC84B] bg-warning-soft px-3 py-2.5 text-sm font-medium text-warning hover:bg-[#FEF0C7] dark:hover:bg-warning-soft/80"
      >
        Simulate salary credit (test only)
      </button>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-5 space-y-3 rounded-xl border border-dashed border-[#FEC84B] bg-warning-soft p-3.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-warning">Simulate salary credit</p>
          <p className="text-xs text-[#93370D] dark:text-warning">
            Test only. No real money moves.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs font-medium text-warning hover:underline"
        >
          Hide
        </button>
      </div>
      <MoneyInput
        label="Amount"
        placeholder="e.g ₦850,000"
        value={amount}
        onChange={setAmount}
        error={amountError}
      />
      <FormInput
        label="Sender name"
        value={senderName}
        onChange={(e) => setSenderName(e.target.value)}
      />
      <FormInput
        label="Narration"
        placeholder="e.g November salary"
        value={narration}
        onChange={(e) => setNarration(e.target.value)}
      />
      <FormAlert
        error={mutation.error}
        fallback="Couldn't start the split run. Add a split rule and try again."
      />
      {sentKobo !== null && (
        <p
          role="status"
          className="rounded-xl border border-[#ABEFC6] bg-success-soft px-3.5 py-2.5 text-sm text-[#067647] dark:border-success/40 dark:text-[#6CE9A6]"
        >
          {formatKoboShort(sentKobo)} split run started. Your rules run against this income.
        </p>
      )}
      <button
        type="submit"
        disabled={mutation.isPending}
        className="h-11 w-full rounded-xl bg-brand text-sm font-medium text-white hover:bg-[#1A8FE6] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {mutation.isPending ? 'Crediting…' : 'Credit salary account'}
      </button>
    </form>
  );
}
