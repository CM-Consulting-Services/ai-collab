// Session flow lock for WBS 9.4.5

import type { ServiceResult } from '../service/types.js';

/**
 * Result of a lock acquisition attempt.
 */
export interface LockAcquisitionResult {
  /** True if lock was acquired. */
  readonly acquired: boolean;
  /** If acquired=false, the ID of the currently active flow. */
  readonly activeFlowId?: string;
}

/**
 * Session-scoped flow lock.
 * Enforces at most one active orchestration flow per session.
 * In-memory implementation for M2; interface designed for future persistence.
 */
export class SessionFlowLock {
  // Map: sessionId -> flowId
  private readonly locks = new Map<string, string>();

  /**
   * Attempts to acquire a lock for the given session.
   *
   * @param sessionId - Session to lock
   * @param flowId - Flow requesting the lock
   * @returns Lock acquisition result
   */
  acquire(sessionId: string, flowId: string): LockAcquisitionResult {
    const activeFlowId = this.locks.get(sessionId);
    if (activeFlowId !== undefined && activeFlowId !== flowId) {
      return { acquired: false, activeFlowId };
    }
    this.locks.set(sessionId, flowId);
    return { acquired: true };
  }

  /**
   * Releases a lock for the given session.
   * Idempotent: releasing a non-existent lock is a no-op.
   *
   * @param sessionId - Session to unlock
   * @param flowId - Flow releasing the lock (must match current lock holder)
   */
  release(sessionId: string, flowId: string): void {
    const activeFlowId = this.locks.get(sessionId);
    if (activeFlowId === flowId) {
      this.locks.delete(sessionId);
    }
  }

  /**
   * Checks if a session is locked and returns the active flow ID if so.
   *
   * @param sessionId - Session to check
   * @returns Active flow ID or undefined
   */
  check(sessionId: string): string | undefined {
    return this.locks.get(sessionId);
  }
}
