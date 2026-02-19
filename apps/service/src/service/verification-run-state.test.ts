/**
 * Tests for verification-run-state.ts — pure state machine.
 *
 * Coverage requirements (plan §C):
 * - All legal transitions
 * - All precedence rules (timeout > cancelled > natural exit)
 * - Terminal state immutability (INV-4)
 * - Illegal transitions (no-op)
 *
 * Step numbers in test names correspond to the canonical pipeline in §B.
 */
import { describe, test, expect } from 'vitest';
import { transitionState, isTerminal } from './verification-run-state.js';
import type { RunEvent } from './verification-run-state.js';

// ---------------------------------------------------------------------------
// isTerminal
// ---------------------------------------------------------------------------

describe('isTerminal', () => {
  test('queued is not terminal', () => {
    expect(isTerminal('queued')).toBe(false);
  });

  test('running is not terminal', () => {
    expect(isTerminal('running')).toBe(false);
  });

  test('success is terminal', () => {
    expect(isTerminal('success')).toBe(true);
  });

  test('failure is terminal', () => {
    expect(isTerminal('failure')).toBe(true);
  });

  test('timeout is terminal', () => {
    expect(isTerminal('timeout')).toBe(true);
  });

  test('cancelled is terminal', () => {
    expect(isTerminal('cancelled')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Legal transitions (Step 2 — process spawned; Step 5 — classify terminal)
// ---------------------------------------------------------------------------

describe('transitionState — legal transitions', () => {
  // queued → running (process spawned)
  test('Step-2: queued + spawned → running', () => {
    expect(transitionState('queued', { type: 'spawned' })).toBe('running');
  });

  // running → success (exit code 0, within timeout)
  test('Step-5: running + exited(0) → success', () => {
    expect(transitionState('running', { type: 'exited', exitCode: 0 })).toBe('success');
  });

  // running → failure (exit code non-zero, within timeout)
  test('Step-5: running + exited(1) → failure', () => {
    expect(transitionState('running', { type: 'exited', exitCode: 1 })).toBe('failure');
  });

  test('Step-5: running + exited(127) → failure', () => {
    expect(transitionState('running', { type: 'exited', exitCode: 127 })).toBe('failure');
  });

  test('Step-5: running + exited(-1) → failure', () => {
    expect(transitionState('running', { type: 'exited', exitCode: -1 })).toBe('failure');
  });

  // running → timeout (timeout elapses before exit)
  test('Step-4: running + timeout → timeout', () => {
    expect(transitionState('running', { type: 'timeout' })).toBe('timeout');
  });

  // running → cancelled (explicit cancel signal)
  test('Step-4: running + cancelled → cancelled', () => {
    expect(transitionState('running', { type: 'cancelled' })).toBe('cancelled');
  });
});

// ---------------------------------------------------------------------------
// Precedence rules (FM-17.2-3)
// ---------------------------------------------------------------------------

describe('transitionState — precedence rules', () => {
  // Rule 1: timeout takes precedence over cancelled
  // When timeout fires first, the state becomes 'timeout'.
  // A subsequent cancelled event is a no-op (terminal state immutable).
  test('Precedence-1: timeout fires first; subsequent cancelled is no-op', () => {
    const afterTimeout = transitionState('running', { type: 'timeout' });
    expect(afterTimeout).toBe('timeout');

    const afterCancelled = transitionState(afterTimeout, { type: 'cancelled' });
    expect(afterCancelled).toBe('timeout'); // unchanged
  });

  // Rule 2: cancelled takes precedence over natural exit
  // When cancel fires first, state becomes 'cancelled'.
  // A subsequent exit event is a no-op.
  test('Precedence-2: cancelled fires first; subsequent exited(0) is no-op', () => {
    const afterCancelled = transitionState('running', { type: 'cancelled' });
    expect(afterCancelled).toBe('cancelled');

    const afterExit = transitionState(afterCancelled, { type: 'exited', exitCode: 0 });
    expect(afterExit).toBe('cancelled'); // unchanged
  });

  test('Precedence-2: cancelled fires first; subsequent exited(1) is no-op', () => {
    const afterCancelled = transitionState('running', { type: 'cancelled' });
    expect(afterCancelled).toBe('cancelled');

    const afterExit = transitionState(afterCancelled, { type: 'exited', exitCode: 1 });
    expect(afterExit).toBe('cancelled'); // unchanged
  });

  // Rule 3: terminal state immutability (INV-4)
  test('Precedence-3: once success, no further transition', () => {
    const afterSuccess = transitionState('running', { type: 'exited', exitCode: 0 });
    expect(afterSuccess).toBe('success');

    const events: RunEvent[] = [
      { type: 'exited', exitCode: 1 },
      { type: 'timeout' },
      { type: 'cancelled' },
      { type: 'spawned' },
    ];

    for (const event of events) {
      expect(transitionState('success', event)).toBe('success');
    }
  });

  test('Precedence-3: once failure, no further transition', () => {
    const events: RunEvent[] = [
      { type: 'exited', exitCode: 0 },
      { type: 'timeout' },
      { type: 'cancelled' },
      { type: 'spawned' },
    ];

    for (const event of events) {
      expect(transitionState('failure', event)).toBe('failure');
    }
  });

  test('Precedence-3: once timeout, no further transition', () => {
    const events: RunEvent[] = [
      { type: 'exited', exitCode: 0 },
      { type: 'exited', exitCode: 1 },
      { type: 'cancelled' },
      { type: 'spawned' },
    ];

    for (const event of events) {
      expect(transitionState('timeout', event)).toBe('timeout');
    }
  });

  test('Precedence-3: once cancelled, no further transition', () => {
    const events: RunEvent[] = [
      { type: 'exited', exitCode: 0 },
      { type: 'exited', exitCode: 1 },
      { type: 'timeout' },
      { type: 'spawned' },
    ];

    for (const event of events) {
      expect(transitionState('cancelled', event)).toBe('cancelled');
    }
  });
});

// ---------------------------------------------------------------------------
// Illegal / no-op transitions
// ---------------------------------------------------------------------------

describe('transitionState — illegal transitions are no-ops', () => {
  // queued + non-spawned events are illegal
  test('queued + exited is no-op', () => {
    expect(transitionState('queued', { type: 'exited', exitCode: 0 })).toBe('queued');
  });

  test('queued + timeout is no-op', () => {
    expect(transitionState('queued', { type: 'timeout' })).toBe('queued');
  });

  test('queued + cancelled is no-op', () => {
    expect(transitionState('queued', { type: 'cancelled' })).toBe('queued');
  });

  // running + spawned is a no-op (already running)
  test('running + spawned is no-op', () => {
    expect(transitionState('running', { type: 'spawned' })).toBe('running');
  });
});

// ---------------------------------------------------------------------------
// Full pipeline walkthrough
// ---------------------------------------------------------------------------

describe('transitionState — full pipeline walkthroughs', () => {
  test('successful run: queued → running → success', () => {
    let state = transitionState('queued', { type: 'spawned' });
    expect(state).toBe('running');

    state = transitionState(state, { type: 'exited', exitCode: 0 });
    expect(state).toBe('success');
    expect(isTerminal(state)).toBe(true);
  });

  test('failed run: queued → running → failure', () => {
    let state = transitionState('queued', { type: 'spawned' });
    expect(state).toBe('running');

    state = transitionState(state, { type: 'exited', exitCode: 2 });
    expect(state).toBe('failure');
    expect(isTerminal(state)).toBe(true);
  });

  test('timed out run: queued → running → timeout', () => {
    let state = transitionState('queued', { type: 'spawned' });
    expect(state).toBe('running');

    state = transitionState(state, { type: 'timeout' });
    expect(state).toBe('timeout');
    expect(isTerminal(state)).toBe(true);
  });

  test('cancelled run: queued → running → cancelled', () => {
    let state = transitionState('queued', { type: 'spawned' });
    expect(state).toBe('running');

    state = transitionState(state, { type: 'cancelled' });
    expect(state).toBe('cancelled');
    expect(isTerminal(state)).toBe(true);
  });
});
