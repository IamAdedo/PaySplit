/** Base error for every state machine failure. */
export class StateMachineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StateMachineError';
  }
}

/** Raised when an event is not allowed from the current state. */
export class InvalidTransitionError extends StateMachineError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTransitionError';
  }
}

/** Raised when an event has several guarded targets and no guard was given. */
export class AmbiguousTransitionError extends StateMachineError {
  constructor(message: string) {
    super(message);
    this.name = 'AmbiguousTransitionError';
  }
}

/** Raised when a machine definition is internally inconsistent. */
export class StateMachineDefinitionError extends StateMachineError {
  constructor(message: string) {
    super(message);
    this.name = 'StateMachineDefinitionError';
  }
}

export type TransitionRule<S extends string, E extends string> = {
  from: S;
  event: E;
  to: S;
  /** Discriminates rules that share the same (from, event) pair. */
  guard?: string;
};

export type StateMachine<S extends string, E extends string> = {
  name: string;
  states: readonly S[];
  initialState: S;
  /**
   * Completion labels, not graph sinks: a state may be terminal and still
   * accept a late event (e.g. a successful payout can be reversed).
   */
  terminalStates: readonly S[];
  transitions: readonly TransitionRule<S, E>[];
};

/** Validates a machine definition and returns it unchanged. */
export function defineStateMachine<S extends string, E extends string>(
  machine: StateMachine<S, E>,
): StateMachine<S, E> {
  if (machine.states.length === 0) {
    throw new StateMachineDefinitionError(`state machine "${machine.name}" has no states`);
  }

  const states = new Set<string>(machine.states);
  if (!states.has(machine.initialState)) {
    throw new StateMachineDefinitionError(
      `state machine "${machine.name}" initial state "${machine.initialState}" is not declared`,
    );
  }
  for (const terminal of machine.terminalStates) {
    if (!states.has(terminal)) {
      throw new StateMachineDefinitionError(
        `state machine "${machine.name}" terminal state "${terminal}" is not declared`,
      );
    }
  }

  const seen = new Set<string>();
  for (const rule of machine.transitions) {
    if (!states.has(rule.from) || !states.has(rule.to)) {
      throw new StateMachineDefinitionError(
        `state machine "${machine.name}" transition ${rule.from} --${rule.event}--> ${rule.to} references an undeclared state`,
      );
    }
    const key = `${rule.from}|${rule.event}|${rule.guard ?? ''}`;
    if (seen.has(key)) {
      throw new StateMachineDefinitionError(
        `state machine "${machine.name}" has a duplicate rule ${rule.from} --${rule.event}--> (guard: ${rule.guard ?? 'none'})`,
      );
    }
    seen.add(key);
  }

  return machine;
}

/** Rules matching a (from, event) pair, optionally narrowed by guard. */
export function transitionsFor<S extends string, E extends string>(
  machine: StateMachine<S, E>,
  from: S,
  event: E,
  guard?: string,
): readonly TransitionRule<S, E>[] {
  return machine.transitions.filter(
    (rule) =>
      rule.from === from && rule.event === event && (guard === undefined || rule.guard === guard),
  );
}

/** Distinct target states for a (from, event) pair. */
export function nextStates<S extends string, E extends string>(
  machine: StateMachine<S, E>,
  from: S,
  event: E,
): S[] {
  return [...new Set(transitionsFor(machine, from, event).map((rule) => rule.to))];
}

/** Whether at least one rule exists for a (from, event) pair. */
export function canTransition<S extends string, E extends string>(
  machine: StateMachine<S, E>,
  from: S,
  event: E,
): boolean {
  return machine.transitions.some((rule) => rule.from === from && rule.event === event);
}

/**
 * Resolves the single target state for an event. Throws
 * {@link InvalidTransitionError} when no rule matches and
 * {@link AmbiguousTransitionError} when several guarded rules match without a
 * guard being supplied.
 */
export function transition<S extends string, E extends string>(
  machine: StateMachine<S, E>,
  from: S,
  event: E,
  guard?: string,
): S {
  const matches = transitionsFor(machine, from, event, guard);

  if (matches.length === 0) {
    throw new InvalidTransitionError(
      guard === undefined
        ? `invalid transition in "${machine.name}": ${from} --${event}-->`
        : `invalid transition in "${machine.name}": ${from} --${event}--> (guard: ${guard})`,
    );
  }

  if (matches.length > 1) {
    const guards = matches.map((rule) => rule.guard ?? 'none').join(', ');
    throw new AmbiguousTransitionError(
      `ambiguous transition in "${machine.name}": ${from} --${event}--> matches guards: ${guards}`,
    );
  }

  return matches[0]!.to;
}

/** Distinct events accepted from a state, in definition order. */
export function availableEvents<S extends string, E extends string>(
  machine: StateMachine<S, E>,
  from: S,
): E[] {
  return [
    ...new Set(machine.transitions.filter((rule) => rule.from === from).map((rule) => rule.event)),
  ];
}

/** Whether a state is one of the machine's terminal labels. */
export function isTerminal<S extends string, E extends string>(
  machine: StateMachine<S, E>,
  state: S,
): boolean {
  return machine.terminalStates.includes(state);
}
