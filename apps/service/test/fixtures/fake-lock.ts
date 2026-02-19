/**
 * Deterministic fake lock for testing concurrency without timing dependencies.
 *
 * NO sleep(), NO setTimeout(), NO race conditions.
 *
 * Explicit state control:
 * - acquireLock(sessionId) → success or throws ORCHESTRATION_IN_PROGRESS
 * - releaseLock(sessionId) → releases lock
 * - isLocked(sessionId) → check state
 */
export class FakeLock {
  private locks = new Map<string, string>(); // sessionId → flowId

  acquireLock(sessionId: string, flowId: string): void {
    if (this.locks.has(sessionId)) {
      throw {
        errorCode: 'ORCHESTRATION_IN_PROGRESS',
        message: 'Flow lock already held',
        details: { activeFlowId: this.locks.get(sessionId) },
      };
    }
    this.locks.set(sessionId, flowId);
  }

  releaseLock(sessionId: string): void {
    this.locks.delete(sessionId);
  }

  isLocked(sessionId: string): boolean {
    return this.locks.has(sessionId);
  }

  reset(): void {
    this.locks.clear();
  }
}
