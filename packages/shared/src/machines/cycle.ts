import { defineStateMachine } from '../state-machine';
import type { TransitionRule } from '../state-machine';

export type CycleState =
  | 'awaiting_income'
  | 'planned'
  | 'cancel_window'
  | 'debiting'
  | 'paying'
  | 'completed'
  | 'completed_with_issues'
  | 'skipped_no_income'
  | 'canceled'
  | 'failed'
  | 'paused_by_admin';

export type CycleEvent =
  | 'income_confirmed'
  | 'payday_reached'
  | 'window_ended'
  | 'notification_sent'
  | 'cancel'
  | 'user_pause'
  | 'execute'
  | 'charge_success'
  | 'charge_failed'
  | 'payouts_settled'
  | 'admin_pause';

export const CYCLE_STATES = [
  'awaiting_income',
  'planned',
  'cancel_window',
  'debiting',
  'paying',
  'completed',
  'completed_with_issues',
  'skipped_no_income',
  'canceled',
  'failed',
  'paused_by_admin',
] as const satisfies readonly CycleState[];

export const CYCLE_TERMINAL_STATES = [
  'completed',
  'completed_with_issues',
  'skipped_no_income',
  'canceled',
  'failed',
] as const satisfies readonly CycleState[];

const adminPauseTransitions: TransitionRule<CycleState, CycleEvent>[] = CYCLE_STATES.filter(
  (state) => state !== 'paused_by_admin' && !CYCLE_TERMINAL_STATES.includes(state as never),
).map((state) => ({ from: state, event: 'admin_pause', to: 'paused_by_admin' }));

/**
 * Cycle lifecycle (PRD §7.2). Resume from `paused_by_admin` restores the
 * pre-pause state persisted by the executor, so it has no static edge here.
 */
export const cycleStateMachine = defineStateMachine<CycleState, CycleEvent>({
  name: 'cycle',
  states: CYCLE_STATES,
  initialState: 'awaiting_income',
  terminalStates: CYCLE_TERMINAL_STATES,
  transitions: [
    { from: 'awaiting_income', event: 'income_confirmed', to: 'planned' },
    { from: 'awaiting_income', event: 'payday_reached', to: 'planned' },
    { from: 'awaiting_income', event: 'window_ended', to: 'skipped_no_income' },
    { from: 'planned', event: 'notification_sent', to: 'cancel_window' },
    { from: 'cancel_window', event: 'cancel', to: 'canceled' },
    { from: 'cancel_window', event: 'user_pause', to: 'canceled' },
    { from: 'cancel_window', event: 'execute', to: 'debiting', guard: 'balance_sufficient' },
    {
      from: 'cancel_window',
      event: 'execute',
      to: 'awaiting_income',
      guard: 'balance_insufficient',
    },
    { from: 'debiting', event: 'charge_success', to: 'paying' },
    { from: 'debiting', event: 'charge_failed', to: 'debiting', guard: 'retries_remaining' },
    { from: 'debiting', event: 'charge_failed', to: 'failed', guard: 'retries_exhausted' },
    { from: 'paying', event: 'payouts_settled', to: 'completed', guard: 'all_success' },
    {
      from: 'paying',
      event: 'payouts_settled',
      to: 'completed_with_issues',
      guard: 'has_issues',
    },
    ...adminPauseTransitions,
  ],
});
