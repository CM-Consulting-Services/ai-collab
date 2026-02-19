/**
 * Pure state machine for verification run lifecycle transitions.
 *
 * Law 3: All state transition decisions are owned by the service layer.
 * Law 4: Transitions are explicit, enumerated, and testable.
 *
 * Legal transitions:
 *   queued    → running   (process spawned)
 *   running   → success   (process exits code 0, within timeout)
 *   running   → failure   (process exits non-zero, within timeout)
 *   running   → timeout   (timeout elapses; process terminated)
 *   running   → cancelled (explicit cancel signal before timeout)
 *
 * Terminal states: success, failure, timeout, cancelled
 * Terminal states are immutable — no transition out of a terminal state is legal.
 *
 * Transition precedence (when multiple events arrive simultaneously):
 *   1. timeout   > cancelled > natural exit (success/failure)
 *   2. Once terminal, state is immutable (INV-4)
 */
import type { RunStateType } from '@ai-collab/protocol';

/**
 * Events that drive state transitions.
 * Discriminated union — each event has a unique `type` literal.
 */
export type RunEvent =
  | { readonly type: 'spawned' }
  | { readonly type: 'exited'; readonly exitCode: number }
  | { readonly type: 'timeout' }
  | { readonly type: 'cancelled' };

/**
 * Apply a single event to the current state and return the next state.
 *
 * Illegal transitions (e.g., event received in terminal state) return the
 * current state unchanged. This is intentional — once a terminal state is
 * assigned, it is immutable (INV-4).
 *
 * Precedence is enforced by callers: the runner resolves concurrent events
 * before calling transitionState. If timeout fires, it calls with 'timeout'
 * before processing any pending exit event.
 *
 * @param current  The current RunState.
 * @param event    The event that occurred.
 * @returns        The next RunState.
 */
export function transitionState(current: RunStateType, event: RunEvent): RunStateType {
  // Terminal states are immutable — reject all transitions.
  if (isTerminal(current)) {
    return current;
  }

  switch (current) {
    case 'queued': {
      if (event.type === 'spawned') {
        return 'running';
      }
      // Any other event from queued is illegal — return unchanged.
      return current;
    }

    case 'running': {
      switch (event.type) {
        case 'timeout':
          return 'timeout';

        case 'cancelled':
          return 'cancelled';

        case 'exited':
          return event.exitCode === 0 ? 'success' : 'failure';

        case 'spawned':
          // Already running — spawned event is a no-op.
          return current;
      }
    }

    default:
      // Exhaustive guard — unreachable given the terminal check above.
      return current;
  }
}

/**
 * Return true if the state is terminal (success, failure, timeout, cancelled).
 * Terminal states cannot be transitioned out of (INV-4).
 *
 * @param state  The state to check.
 * @returns      true if terminal, false if transient (queued, running).
 */
export function isTerminal(state: RunStateType): boolean {
  return state === 'success' || state === 'failure' || state === 'timeout' || state === 'cancelled';
}
