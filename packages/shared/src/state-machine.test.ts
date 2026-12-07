import { describe, expect, it } from 'vitest';

import {
  AmbiguousTransitionError,
  availableEvents,
  canTransition,
  defineStateMachine,
  InvalidTransitionError,
  isTerminal,
  nextStates,
  StateMachineDefinitionError,
  transition,
} from './index';

type TestState = 'a' | 'b' | 'c' | 'd';
type TestEvent = 'go' | 'stop' | 'branch' | 'reset';

const machine = defineStateMachine<TestState, TestEvent>({
  name: 'test',
  states: ['a', 'b', 'c', 'd'],
  initialState: 'a',
  terminalStates: ['d'],
  transitions: [
    { from: 'a', event: 'go', to: 'b' },
    { from: 'b', event: 'stop', to: 'c' },
    { from: 'b', event: 'branch', to: 'c', guard: 'left' },
    { from: 'b', event: 'branch', to: 'd', guard: 'right' },
    { from: 'c', event: 'reset', to: 'a' },
  ],
});

describe('defineStateMachine', () => {
  it('returns the machine when the definition is valid', () => {
    expect(machine.name).toBe('test');
  });

  it('rejects an empty state list', () => {
    expect(() =>
      defineStateMachine({
        name: 'x',
        states: [],
        initialState: 'a',
        terminalStates: [],
        transitions: [],
      }),
    ).toThrow(StateMachineDefinitionError);
  });

  it('rejects an initial state outside the state list', () => {
    expect(() =>
      defineStateMachine({
        name: 'x',
        states: ['a'],
        initialState: 'b' as 'a',
        terminalStates: [],
        transitions: [],
      }),
    ).toThrow(StateMachineDefinitionError);
  });

  it('rejects terminal states outside the state list', () => {
    expect(() =>
      defineStateMachine({
        name: 'x',
        states: ['a'],
        initialState: 'a',
        terminalStates: ['b' as 'a'],
        transitions: [],
      }),
    ).toThrow(StateMachineDefinitionError);
  });

  it('rejects transitions referencing unknown states', () => {
    expect(() =>
      defineStateMachine({
        name: 'x',
        states: ['a'],
        initialState: 'a',
        terminalStates: [],
        transitions: [{ from: 'a', event: 'go' as never, to: 'b' as 'a' }],
      }),
    ).toThrow(StateMachineDefinitionError);
  });

  it('rejects duplicate (from, event, guard) rules', () => {
    expect(() =>
      defineStateMachine({
        name: 'x',
        states: ['a', 'b'],
        initialState: 'a',
        terminalStates: [],
        transitions: [
          { from: 'a', event: 'go' as never, to: 'b' },
          { from: 'a', event: 'go' as never, to: 'b' },
        ],
      }),
    ).toThrow(StateMachineDefinitionError);
  });
});

describe('transition', () => {
  it('follows a deterministic rule', () => {
    expect(transition(machine, 'a', 'go')).toBe('b');
    expect(transition(machine, 'b', 'stop')).toBe('c');
    expect(transition(machine, 'c', 'reset')).toBe('a');
  });

  it('selects a guarded rule by guard name', () => {
    expect(transition(machine, 'b', 'branch', 'left')).toBe('c');
    expect(transition(machine, 'b', 'branch', 'right')).toBe('d');
  });

  it('rejects unknown transitions', () => {
    expect(() => transition(machine, 'a', 'stop')).toThrow(InvalidTransitionError);
    expect(() => transition(machine, 'd', 'reset')).toThrow(InvalidTransitionError);
  });

  it('rejects an unknown guard', () => {
    expect(() => transition(machine, 'b', 'branch', 'nope')).toThrow(InvalidTransitionError);
  });

  it('rejects ambiguous transitions unless a guard is given', () => {
    expect(() => transition(machine, 'b', 'branch')).toThrow(AmbiguousTransitionError);
    expect(() => transition(machine, 'b', 'branch')).toThrow(/left/);
  });

  it('names guardless rules when reporting ambiguity', () => {
    const mixed = defineStateMachine<TestState, TestEvent>({
      name: 'mixed',
      states: ['a', 'b', 'c'],
      initialState: 'a',
      terminalStates: [],
      transitions: [
        { from: 'a', event: 'go', to: 'b' },
        { from: 'a', event: 'go', to: 'c', guard: 'other' },
      ],
    });
    expect(() => transition(mixed, 'a', 'go')).toThrow(/none/);
  });
});

describe('introspection', () => {
  it('lists next states for an event', () => {
    expect(nextStates(machine, 'b', 'branch')).toEqual(['c', 'd']);
    expect(nextStates(machine, 'a', 'go')).toEqual(['b']);
    expect(nextStates(machine, 'a', 'stop')).toEqual([]);
  });

  it('reports whether a transition exists', () => {
    expect(canTransition(machine, 'a', 'go')).toBe(true);
    expect(canTransition(machine, 'a', 'stop')).toBe(false);
  });

  it('lists available events in definition order without duplicates', () => {
    expect(availableEvents(machine, 'b')).toEqual(['stop', 'branch']);
    expect(availableEvents(machine, 'd')).toEqual([]);
  });

  it('reports terminal states', () => {
    expect(isTerminal(machine, 'd')).toBe(true);
    expect(isTerminal(machine, 'a')).toBe(false);
  });
});
