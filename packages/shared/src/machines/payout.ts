import { defineStateMachine } from '../state-machine';

export type PayoutState =
  | 'queued'
  | 'submitted'
  | 'pending'
  | 'success'
  | 'failed_retryable'
  | 'refund_due'
  | 'refunded'
  | 'reversed';

export type PayoutEvent =
  | 'submit'
  | 'provider_ack'
  | 'still_pending'
  | 'transfer_success'
  | 'transfer_failed'
  | 'retry_window_expired'
  | 'refund_success'
  | 'transfer_reversed';

export const PAYOUT_STATES = [
  'queued',
  'submitted',
  'pending',
  'success',
  'failed_retryable',
  'refund_due',
  'refunded',
  'reversed',
] as const satisfies readonly PayoutState[];

export const PAYOUT_TERMINAL_STATES = [
  'success',
  'refunded',
  'reversed',
] as const satisfies readonly PayoutState[];

/**
 * Payout lifecycle (PRD §7.3). `success` is a terminal label but can still be
 * reversed by a late `transfer.reversed` webhook.
 */
export const payoutStateMachine = defineStateMachine<PayoutState, PayoutEvent>({
  name: 'payout',
  states: PAYOUT_STATES,
  initialState: 'queued',
  terminalStates: PAYOUT_TERMINAL_STATES,
  transitions: [
    { from: 'queued', event: 'submit', to: 'submitted' },
    { from: 'submitted', event: 'provider_ack', to: 'pending' },
    { from: 'pending', event: 'still_pending', to: 'pending' },
    { from: 'submitted', event: 'transfer_success', to: 'success' },
    { from: 'pending', event: 'transfer_success', to: 'success' },
    { from: 'submitted', event: 'transfer_failed', to: 'failed_retryable' },
    { from: 'pending', event: 'transfer_failed', to: 'failed_retryable' },
    { from: 'failed_retryable', event: 'retry_window_expired', to: 'refund_due' },
    { from: 'refund_due', event: 'refund_success', to: 'refunded' },
    { from: 'success', event: 'transfer_reversed', to: 'reversed' },
  ],
});
