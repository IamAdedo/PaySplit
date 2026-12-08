import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  AmbiguousTransitionError,
  cycleStateMachine,
  InvalidTransitionError,
  isMandateDebitAllowed,
  isTerminal,
  mandateStateMachine,
  nextStates,
  payoutStateMachine,
  StateMachineError,
  transition,
} from './index';
import type { StateMachine } from './index';

describe('mandate state machine', () => {
  it('follows the authorization lifecycle', () => {
    expect(transition(mandateStateMachine, 'pending_authorization', 'authorization_created')).toBe(
      'authorized',
    );
    expect(transition(mandateStateMachine, 'authorized', 'authorization_active')).toBe('active');
  });

  it('fails from pending or authorized', () => {
    expect(transition(mandateStateMachine, 'pending_authorization', 'authorization_failed')).toBe(
      'failed',
    );
    expect(transition(mandateStateMachine, 'authorized', 'authorization_failed')).toBe('failed');
  });

  it('revokes or suspends only an active mandate', () => {
    expect(transition(mandateStateMachine, 'active', 'revoke')).toBe('revoked');
    expect(transition(mandateStateMachine, 'active', 'suspend')).toBe('suspended');
    expect(() => transition(mandateStateMachine, 'authorized', 'revoke')).toThrow(
      InvalidTransitionError,
    );
  });

  it('marks failed, revoked, suspended as terminal', () => {
    expect(isTerminal(mandateStateMachine, 'failed')).toBe(true);
    expect(isTerminal(mandateStateMachine, 'revoked')).toBe(true);
    expect(isTerminal(mandateStateMachine, 'suspended')).toBe(true);
    expect(isTerminal(mandateStateMachine, 'active')).toBe(false);
  });

  it('allows debits only when active and past the first-debit delay (B3)', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    expect(
      isMandateDebitAllowed(
        { status: 'active', firstDebitAfter: new Date('2026-12-08T11:00:00Z') },
        now,
      ),
    ).toBe(true);
    expect(
      isMandateDebitAllowed(
        { status: 'active', firstDebitAfter: new Date('2026-12-08T13:00:00Z') },
        now,
      ),
    ).toBe(false);
    expect(isMandateDebitAllowed({ status: 'active', firstDebitAfter: null }, now)).toBe(false);
    expect(
      isMandateDebitAllowed(
        { status: 'authorized', firstDebitAfter: new Date('2026-12-08T11:00:00Z') },
        now,
      ),
    ).toBe(false);
  });
});

describe('cycle state machine', () => {
  it('moves from awaiting income to planned on income or payday', () => {
    expect(transition(cycleStateMachine, 'awaiting_income', 'income_confirmed')).toBe('planned');
    expect(transition(cycleStateMachine, 'awaiting_income', 'payday_reached')).toBe('planned');
  });

  it('skips a cycle when the window ends without income', () => {
    expect(transition(cycleStateMachine, 'awaiting_income', 'window_ended')).toBe(
      'skipped_no_income',
    );
  });

  it('opens the cancel window after the notification', () => {
    expect(transition(cycleStateMachine, 'planned', 'notification_sent')).toBe('cancel_window');
  });

  it('cancels during the cancel window', () => {
    expect(transition(cycleStateMachine, 'cancel_window', 'cancel')).toBe('canceled');
    expect(transition(cycleStateMachine, 'cancel_window', 'user_pause')).toBe('canceled');
  });

  it('branches on the real-time balance at execute time', () => {
    expect(transition(cycleStateMachine, 'cancel_window', 'execute', 'balance_sufficient')).toBe(
      'debiting',
    );
    expect(transition(cycleStateMachine, 'cancel_window', 'execute', 'balance_insufficient')).toBe(
      'awaiting_income',
    );
    expect(() => transition(cycleStateMachine, 'cancel_window', 'execute')).toThrow(
      AmbiguousTransitionError,
    );
  });

  it('moves from debiting to paying on charge success', () => {
    expect(transition(cycleStateMachine, 'debiting', 'charge_success')).toBe('paying');
  });

  it('branches on retries after a failed charge', () => {
    expect(transition(cycleStateMachine, 'debiting', 'charge_failed', 'retries_remaining')).toBe(
      'debiting',
    );
    expect(transition(cycleStateMachine, 'debiting', 'charge_failed', 'retries_exhausted')).toBe(
      'failed',
    );
  });

  it('completes or completes with issues after all payouts settle', () => {
    expect(transition(cycleStateMachine, 'paying', 'payouts_settled', 'all_success')).toBe(
      'completed',
    );
    expect(transition(cycleStateMachine, 'paying', 'payouts_settled', 'has_issues')).toBe(
      'completed_with_issues',
    );
  });

  it('pauses any non-terminal cycle for the admin kill switch', () => {
    for (const state of [
      'awaiting_income',
      'planned',
      'cancel_window',
      'debiting',
      'paying',
    ] as const) {
      expect(transition(cycleStateMachine, state, 'admin_pause')).toBe('paused_by_admin');
    }
    expect(() => transition(cycleStateMachine, 'completed', 'admin_pause')).toThrow(
      InvalidTransitionError,
    );
  });

  it('marks the terminal cycle states', () => {
    const terminal = cycleStateMachine.states.filter((state) =>
      isTerminal(cycleStateMachine, state),
    );
    expect(terminal).toEqual([
      'completed',
      'completed_with_issues',
      'skipped_no_income',
      'canceled',
      'failed',
    ]);
  });
});

describe('payout state machine', () => {
  it('walks queued to pending through the provider', () => {
    expect(transition(payoutStateMachine, 'queued', 'submit')).toBe('submitted');
    expect(transition(payoutStateMachine, 'submitted', 'provider_ack')).toBe('pending');
  });

  it('keeps polling a pending transfer', () => {
    expect(transition(payoutStateMachine, 'pending', 'still_pending')).toBe('pending');
  });

  it('succeeds from submitted or pending', () => {
    expect(transition(payoutStateMachine, 'submitted', 'transfer_success')).toBe('success');
    expect(transition(payoutStateMachine, 'pending', 'transfer_success')).toBe('success');
  });

  it('marks failures retryable from submitted or pending', () => {
    expect(transition(payoutStateMachine, 'submitted', 'transfer_failed')).toBe('failed_retryable');
    expect(transition(payoutStateMachine, 'pending', 'transfer_failed')).toBe('failed_retryable');
  });

  it('refunds after the retry window expires', () => {
    expect(transition(payoutStateMachine, 'failed_retryable', 'retry_window_expired')).toBe(
      'refund_due',
    );
    expect(transition(payoutStateMachine, 'refund_due', 'refund_success')).toBe('refunded');
  });

  it('records a reversal after success', () => {
    expect(transition(payoutStateMachine, 'success', 'transfer_reversed')).toBe('reversed');
  });

  it('rejects out-of-order events', () => {
    expect(() => transition(payoutStateMachine, 'queued', 'transfer_success')).toThrow(
      InvalidTransitionError,
    );
  });

  it('labels settled payout states terminal', () => {
    expect(isTerminal(payoutStateMachine, 'success')).toBe(true);
    expect(isTerminal(payoutStateMachine, 'refunded')).toBe(true);
    expect(isTerminal(payoutStateMachine, 'reversed')).toBe(true);
    expect(isTerminal(payoutStateMachine, 'pending')).toBe(false);
  });
});

function eventArb<S extends string, E extends string>(
  machine: StateMachine<S, E>,
): fc.Arbitrary<E> {
  return fc.constantFrom(...machine.transitions.map((rule) => rule.event));
}

function assertSequenceSafety<S extends string, E extends string>(
  machine: StateMachine<S, E>,
): void {
  fc.assert(
    fc.property(fc.array(eventArb(machine), { maxLength: 20 }), (events) => {
      let state = machine.initialState;
      for (const event of events) {
        try {
          state = transition(machine, state, event);
        } catch (error) {
          expect(error).toBeInstanceOf(StateMachineError);
        }
      }
      expect(machine.states).toContain(state);
    }),
  );
}

describe('state machine properties', () => {
  it('random mandate event sequences never leave the declared states', () => {
    assertSequenceSafety(mandateStateMachine);
  });

  it('random cycle event sequences never leave the declared states', () => {
    assertSequenceSafety(cycleStateMachine);
  });

  it('random payout event sequences never leave the declared states', () => {
    assertSequenceSafety(payoutStateMachine);
  });

  it('next states are always distinct', () => {
    fc.assert(
      fc.property(fc.constantFrom(...cycleStateMachine.states), (state) => {
        const targets = nextStates(cycleStateMachine, state, 'admin_pause');
        expect(new Set(targets).size).toBe(targets.length);
      }),
    );
  });
});
