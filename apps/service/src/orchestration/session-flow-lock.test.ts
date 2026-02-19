// Session flow lock tests for WBS 9.4.5

import { describe, it, expect } from 'vitest';
import { SessionFlowLock } from './session-flow-lock.js';

describe('session-flow-lock', () => {
  describe('SessionFlowLock', () => {
    it('SFL-LOCK-1: rejects second flow when session is locked', () => {
      const lock = new SessionFlowLock();
      const sessionId = 'session-1';
      const flow1 = 'flow-1';
      const flow2 = 'flow-2';

      // First flow acquires lock
      const result1 = lock.acquire(sessionId, flow1);
      expect(result1.acquired).toBe(true);

      // Second flow cannot acquire lock
      const result2 = lock.acquire(sessionId, flow2);
      expect(result2.acquired).toBe(false);
      expect(result2.activeFlowId).toBe(flow1);
    });

    it('SFL-RELEASE-1: allows new flow after lock released', () => {
      const lock = new SessionFlowLock();
      const sessionId = 'session-1';
      const flow1 = 'flow-1';
      const flow2 = 'flow-2';

      // First flow acquires and releases lock
      lock.acquire(sessionId, flow1);
      lock.release(sessionId, flow1);

      // Second flow can now acquire lock
      const result = lock.acquire(sessionId, flow2);
      expect(result.acquired).toBe(true);
    });

    it('SFL-CHECK-1: check returns active flow ID', () => {
      const lock = new SessionFlowLock();
      const sessionId = 'session-1';
      const flowId = 'flow-1';

      // No lock initially
      expect(lock.check(sessionId)).toBeUndefined();

      // Lock acquired
      lock.acquire(sessionId, flowId);
      expect(lock.check(sessionId)).toBe(flowId);

      // Lock released
      lock.release(sessionId, flowId);
      expect(lock.check(sessionId)).toBeUndefined();
    });

    it('allows same flow to re-acquire lock', () => {
      const lock = new SessionFlowLock();
      const sessionId = 'session-1';
      const flowId = 'flow-1';

      const result1 = lock.acquire(sessionId, flowId);
      expect(result1.acquired).toBe(true);

      const result2 = lock.acquire(sessionId, flowId);
      expect(result2.acquired).toBe(true);
    });

    it('release is idempotent', () => {
      const lock = new SessionFlowLock();
      const sessionId = 'session-1';
      const flowId = 'flow-1';

      lock.acquire(sessionId, flowId);
      lock.release(sessionId, flowId);
      lock.release(sessionId, flowId); // Second release is no-op

      // New flow can acquire
      const result = lock.acquire(sessionId, 'flow-2');
      expect(result.acquired).toBe(true);
    });

    it('release by wrong flow does not release lock', () => {
      const lock = new SessionFlowLock();
      const sessionId = 'session-1';
      const flow1 = 'flow-1';
      const flow2 = 'flow-2';

      lock.acquire(sessionId, flow1);
      lock.release(sessionId, flow2); // Wrong flow tries to release

      // Lock still held by flow1
      expect(lock.check(sessionId)).toBe(flow1);
    });

    it('different sessions can lock independently', () => {
      const lock = new SessionFlowLock();
      const session1 = 'session-1';
      const session2 = 'session-2';
      const flow1 = 'flow-1';
      const flow2 = 'flow-2';

      const result1 = lock.acquire(session1, flow1);
      const result2 = lock.acquire(session2, flow2);

      expect(result1.acquired).toBe(true);
      expect(result2.acquired).toBe(true);
    });

    it('SFL-LOCK-CONCURRENCY-1: handles rapid lock/release cycles', () => {
      const lock = new SessionFlowLock();
      const sessionId = 'session-1';

      for (let i = 0; i < 100; i++) {
        const flowId = `flow-${i}`;
        const acquired = lock.acquire(sessionId, flowId);
        expect(acquired.acquired).toBe(true);
        lock.release(sessionId, flowId);
      }

      // No lock held at end
      expect(lock.check(sessionId)).toBeUndefined();
    });
  });
});
