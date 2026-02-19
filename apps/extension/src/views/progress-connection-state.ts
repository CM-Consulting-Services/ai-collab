/**
 * Progress Connection State Manager
 *
 * Manages SSE connection state with disconnect as terminal state.
 * No auto-reconnect - manual retry only.
 *
 * WBS 13.2.2 - Part 1
 */

/**
 * Connection states for orchestration progress
 */
export type ConnectionState =
  | 'initializing'
  | 'connected'
  | 'disconnected';

/**
 * Connection state manager for progress view
 *
 * Enforces terminal disconnect state (no auto-reconnect)
 */
export class ProgressConnectionState {
  private currentState: ConnectionState;

  constructor(initialState: ConnectionState = 'initializing') {
    this.currentState = initialState;
  }

  /**
   * Get current connection state
   */
  public getState(): ConnectionState {
    return this.currentState;
  }

  /**
   * Transition to a new connection state
   *
   * @param newState - Target state
   * @throws Error if transition is invalid
   */
  public transitionTo(newState: ConnectionState): void {
    if (!this.isValidTransition(this.currentState, newState)) {
      throw new Error(
        `Invalid connection state transition: ${this.currentState} -> ${newState}`
      );
    }

    this.currentState = newState;
  }

  /**
   * Check if state transition is valid
   *
   * Valid transitions:
   * - initializing -> connected
   * - initializing -> disconnected
   * - connected -> disconnected
   * - disconnected is terminal (no transitions out)
   */
  private isValidTransition(from: ConnectionState, to: ConnectionState): boolean {
    // No-op transitions are always valid
    if (from === to) {
      return true;
    }

    // Define valid transition matrix
    const validTransitions: Record<ConnectionState, ConnectionState[]> = {
      initializing: ['connected', 'disconnected'],
      connected: ['disconnected'],
      disconnected: [], // Terminal state
    };

    return validTransitions[from].includes(to);
  }

  /**
   * Check if current state is terminal
   */
  public isTerminal(): boolean {
    return this.currentState === 'disconnected';
  }

  /**
   * Reset to initial state (used for retry with new stream)
   */
  public reset(): void {
    this.currentState = 'initializing';
  }
}
