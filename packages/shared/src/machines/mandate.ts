import { defineStateMachine } from '../state-machine';

export type MandateState =
  'pending_authorization' | 'authorized' | 'active' | 'failed' | 'revoked' | 'suspended';

export type MandateEvent =
  'authorization_created' | 'authorization_active' | 'authorization_failed' | 'revoke' | 'suspend';

export const MANDATE_STATES = [
  'pending_authorization',
  'authorized',
  'active',
  'failed',
  'revoked',
  'suspended',
] as const satisfies readonly MandateState[];

/** States with no outgoing transitions in v1 (retry creates a new mandate). */
export const MANDATE_TERMINAL_STATES = [
  'failed',
  'revoked',
  'suspended',
] as const satisfies readonly MandateState[];

/** Direct debit mandate lifecycle (PRD §7.1). */
export const mandateStateMachine = defineStateMachine<MandateState, MandateEvent>({
  name: 'mandate',
  states: MANDATE_STATES,
  initialState: 'pending_authorization',
  terminalStates: MANDATE_TERMINAL_STATES,
  transitions: [
    { from: 'pending_authorization', event: 'authorization_created', to: 'authorized' },
    { from: 'authorized', event: 'authorization_active', to: 'active' },
    { from: 'pending_authorization', event: 'authorization_failed', to: 'failed' },
    { from: 'authorized', event: 'authorization_failed', to: 'failed' },
    { from: 'active', event: 'revoke', to: 'revoked' },
    { from: 'active', event: 'suspend', to: 'suspended' },
  ],
});

/** Six hours between mandate authorization and the first allowed debit (B3). */
export const FIRST_DEBIT_DELAY_MS = 6 * 60 * 60 * 1000;

export type MandateDebitState = {
  status: MandateState;
  firstDebitAfter: Date | null;
};

/**
 * Whether a debit may be initiated for this mandate: it must be active and
 * past the first-debit delay (PRD B3).
 */
export function isMandateDebitAllowed(mandate: MandateDebitState, now: Date): boolean {
  return (
    mandate.status === 'active' &&
    mandate.firstDebitAfter !== null &&
    now.getTime() >= mandate.firstDebitAfter.getTime()
  );
}
