'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { MoneyInput } from '@/components/ui/money-input';
import { Modal } from '@/features/destinations/components/Modal';
import { useAccessToken } from '@/lib/use-access-token';
import {
  formatKoboShort,
  formatNairaInput,
  koboToNaira,
  nairaToKobo,
  parseNaira,
} from '@/lib/money';

import { useMoveWalletFundsMutation } from '../wallets.queries';
import type { WalletView } from '../wallets.types';

/**
 * FR-11: move money from a wallet back to the salary account. Two steps: enter the amount,
 * then confirm source, destination and amount before the request is sent.
 */
export function MoveFundsModal({ wallet, onClose }: { wallet: WalletView; onClose: () => void }) {
  const accessToken = useAccessToken();
  const move = useMoveWalletFundsMutation(accessToken);
  const [amountText, setAmountText] = useState('');
  const [step, setStep] = useState<'amount' | 'confirm' | 'done'>('amount');
  const [inputError, setInputError] = useState<string>();

  const amountKobo = nairaToKobo(parseNaira(amountText) ?? 0);

  const review = () => {
    if (!(amountKobo > 0)) return setInputError('Enter the amount to move');
    if (amountKobo > wallet.balance)
      return setInputError(`You can move up to ${formatKoboShort(wallet.balance)}`);
    setInputError(undefined);
    setStep('confirm');
  };

  const confirm = () =>
    move.mutate({ id: wallet.id, amount: amountKobo }, { onSuccess: () => setStep('done') });

  if (step === 'done') {
    return (
      <Modal
        title="Money moved"
        onClose={onClose}
        className="max-w-[520px]"
        footer={
          <Button fullWidth onClick={onClose}>
            Done
          </Button>
        }
      >
        <p className="text-center text-[15px] text-ink-secondary">
          {formatKoboShort(amountKobo)} is on its way from{' '}
          <strong className="text-ink">{wallet.name}</strong> to your salary account. It shows in
          your transaction history once it completes.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      title={step === 'amount' ? 'Move to Salary Account' : 'Confirm Move'}
      description={
        step === 'amount' ? 'Move money from this wallet back to your salary account.' : undefined
      }
      onClose={onClose}
      isBusy={move.isPending}
      className="max-w-[560px]"
      footer={
        step === 'amount' ? (
          <>
            <Button variant="secondary" fullWidth onClick={onClose}>
              Cancel
            </Button>
            <Button fullWidth onClick={review} disabled={wallet.balance <= 0}>
              Continue
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setStep('amount')}
              disabled={move.isPending}
            >
              Go Back
            </Button>
            <Button fullWidth onClick={confirm} isLoading={move.isPending}>
              Move {formatKoboShort(amountKobo)}
            </Button>
          </>
        )
      }
    >
      {step === 'amount' ? (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            review();
          }}
        >
          <div className="flex items-center justify-between rounded-xl bg-brand-tint px-4 py-3 text-sm">
            <span className="text-[#026AA2] dark:text-brand-light">Available in {wallet.name}</span>
            <span className="font-semibold text-ink">{formatKoboShort(wallet.balance)}</span>
          </div>
          <MoneyInput
            label="Amount (₦)"
            placeholder="e.g ₦50,000"
            autoFocus
            value={amountText}
            onChange={(value) => {
              setAmountText(value);
              setInputError(undefined);
            }}
            error={inputError}
            disabled={wallet.balance <= 0}
            hint={wallet.balance <= 0 ? 'This wallet has no funds to move.' : undefined}
          />
          {wallet.balance > 0 && (
            <button
              type="button"
              onClick={() => setAmountText(formatNairaInput(String(koboToNaira(wallet.balance))))}
              className="text-sm font-medium text-brand hover:underline"
            >
              Move everything
            </button>
          )}
        </form>
      ) : (
        <div className="space-y-4">
          <FormAlert error={move.error} fallback="Unable to move the money." />
          <dl className="divide-y divide-border-subtle rounded-2xl border border-border-subtle text-[15px]">
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-ink-muted">From</dt>
              <dd className="font-medium text-ink">{wallet.name} wallet</dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-ink-muted">To</dt>
              <dd className="font-medium text-ink">Your salary account</dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-ink-muted">Amount</dt>
              <dd className="font-semibold text-ink">{formatKoboShort(amountKobo)}</dd>
            </div>
          </dl>
        </div>
      )}
    </Modal>
  );
}
