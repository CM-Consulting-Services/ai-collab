// Flow cancellation for WBS 9.4.4

/**
 * Cancellation signal for flows.
 * Allows cooperative cancellation: flow executor checks signal and stops gracefully.
 */
export class CancellationSignal {
  private cancelled = false;

  /**
   * Requests cancellation.
   * Idempotent: multiple cancel() calls have no additional effect.
   */
  cancel(): void {
    this.cancelled = true;
  }

  /**
   * Checks if cancellation has been requested.
   */
  isCancelled(): boolean {
    return this.cancelled;
  }
}
