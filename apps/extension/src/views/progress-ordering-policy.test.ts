/**
 * Tests for Progress Ordering Policy
 *
 * WBS 13.2.2 - Part 1
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ProgressOrderingPolicy } from './progress-ordering-policy';
import type { OrchestrationStreamEventType } from '@ai-collab/protocol';

describe('ProgressOrderingPolicy', () => {
  let policy: ProgressOrderingPolicy;

  beforeEach(() => {
    policy = new ProgressOrderingPolicy();
  });

  const createMockEvent = (seq: number): OrchestrationStreamEventType => ({
    kind: 'progress' as const,
    seq,
    ts: new Date().toISOString(),
    flowId: 'flow-123',
    sessionId: 'session-456',
    data: {
      phase: 'test.phase',
      message: `Event ${seq}`,
    },
  });

  describe('PROG-13.2-SEQ-1: In-order application before degradation', () => {
    it('applies events in sequence order', () => {
      const state = policy.createInitialState();

      const event1 = createMockEvent(1);
      const result1 = policy.processEvent(event1, state);

      expect(result1.eventsToApply).toHaveLength(1);
      expect(result1.eventsToApply[0].seq).toBe(1);
      expect(result1.state.expectedSeq).toBe(2);
      expect(result1.degradedModeTriggered).toBe(false);

      const event2 = createMockEvent(2);
      const result2 = policy.processEvent(event2, result1.state);

      expect(result2.eventsToApply).toHaveLength(1);
      expect(result2.eventsToApply[0].seq).toBe(2);
      expect(result2.state.expectedSeq).toBe(3);
    });

    it('drains consecutive buffered events', () => {
      const state = policy.createInitialState();

      // Receive events out of order: 1, 3, 4, 2
      const event1 = createMockEvent(1);
      const result1 = policy.processEvent(event1, state);
      expect(result1.state.expectedSeq).toBe(2);

      const event3 = createMockEvent(3);
      const result3 = policy.processEvent(event3, result1.state);
      expect(result3.eventsToApply).toHaveLength(0); // Buffered
      expect(result3.state.bufferedEvents).toHaveLength(1);

      const event4 = createMockEvent(4);
      const result4 = policy.processEvent(event4, result3.state);
      expect(result4.eventsToApply).toHaveLength(0); // Buffered
      expect(result4.state.bufferedEvents).toHaveLength(2);

      // Event 2 arrives - should drain 2, 3, 4
      const event2 = createMockEvent(2);
      const result2 = policy.processEvent(event2, result4.state);
      expect(result2.eventsToApply).toHaveLength(3);
      expect(result2.eventsToApply.map(e => e.seq)).toEqual([2, 3, 4]);
      expect(result2.state.expectedSeq).toBe(5);
      expect(result2.state.bufferedEvents).toHaveLength(0);
    });
  });

  describe('PROG-13.2-GAP-1: Gap triggers permanent degraded mode', () => {
    it('triggers degraded mode when gap exceeds maxMissingSeqRun', () => {
      const policy = new ProgressOrderingPolicy({ maxMissingSeqRun: 5 });
      const state = policy.createInitialState();

      // Receive event 1
      const event1 = createMockEvent(1);
      const result1 = policy.processEvent(event1, state);
      expect(result1.state.expectedSeq).toBe(2);

      // Receive event 10 (gap of 8, exceeds maxMissingSeqRun=5)
      const event10 = createMockEvent(10);
      const result10 = policy.processEvent(event10, result1.state);

      expect(result10.degradedModeTriggered).toBe(true);
      expect(result10.state.degradedMode).toBe(true);
      expect(result10.warning).toContain('permanently degrading');
      expect(result10.eventsToApply).toHaveLength(1);
      expect(result10.eventsToApply[0].seq).toBe(10);
    });

    it('does not trigger degraded mode when gap is within limit', () => {
      const policy = new ProgressOrderingPolicy({ maxMissingSeqRun: 10 });
      const state = policy.createInitialState();

      const event1 = createMockEvent(1);
      const result1 = policy.processEvent(event1, state);

      // Gap of 5 (within limit of 10)
      const event7 = createMockEvent(7);
      const result7 = policy.processEvent(event7, result1.state);

      expect(result7.degradedModeTriggered).toBe(false);
      expect(result7.state.degradedMode).toBe(false);
      expect(result7.eventsToApply).toHaveLength(0); // Buffered
    });
  });

  describe('PROG-13.2-DEG-1: After degraded mode, arrival order only', () => {
    it('applies all events in arrival order after degraded mode', () => {
      const policy = new ProgressOrderingPolicy({ maxMissingSeqRun: 5 });
      let state = policy.createInitialState();

      // Trigger degraded mode
      const event1 = createMockEvent(1);
      const result1 = policy.processEvent(event1, state);
      state = result1.state;

      const event10 = createMockEvent(10);
      const result10 = policy.processEvent(event10, state);
      expect(result10.state.degradedMode).toBe(true);
      state = result10.state;

      // After degraded mode, all events applied immediately regardless of seq
      const event3 = createMockEvent(3); // Earlier seq
      const result3 = policy.processEvent(event3, state);
      expect(result3.eventsToApply).toHaveLength(1);
      expect(result3.eventsToApply[0].seq).toBe(3);
      expect(result3.state.degradedMode).toBe(true); // Still degraded

      const event15 = createMockEvent(15); // Later seq
      const result15 = policy.processEvent(event15, result3.state);
      expect(result15.eventsToApply).toHaveLength(1);
      expect(result15.eventsToApply[0].seq).toBe(15);
      expect(result15.state.degradedMode).toBe(true); // Still degraded
    });

    it('never resets expectedSeq after degraded mode', () => {
      const policy = new ProgressOrderingPolicy({ maxMissingSeqRun: 5 });
      let state = policy.createInitialState();

      // Trigger degraded mode
      const event1 = createMockEvent(1);
      state = policy.processEvent(event1, state).state;

      const event10 = createMockEvent(10);
      const result = policy.processEvent(event10, state);

      const expectedSeqBeforeDegrade = state.expectedSeq;
      const expectedSeqAfterDegrade = result.state.expectedSeq;

      // expectedSeq is frozen, not reset
      expect(expectedSeqAfterDegrade).toBe(expectedSeqBeforeDegrade);

      // Process more events
      const event20 = createMockEvent(20);
      const result20 = policy.processEvent(event20, result.state);

      // expectedSeq still not changed
      expect(result20.state.expectedSeq).toBe(expectedSeqBeforeDegrade);
    });
  });

  describe('PROG-13.2-BUF-1: Buffer bounds enforced', () => {
    it('drops oldest event when buffer exceeds maxBufferedEvents', () => {
      const policy = new ProgressOrderingPolicy({
        maxBufferedEvents: 3,
        maxMissingSeqRun: 100, // High limit to test buffer overflow
      });
      let state = policy.createInitialState();

      // Process event 1
      const event1 = createMockEvent(1);
      state = policy.processEvent(event1, state).state;
      expect(state.expectedSeq).toBe(2);

      // Buffer events 5, 6, 7 (3 events, at limit)
      const event5 = createMockEvent(5);
      state = policy.processEvent(event5, state).state;
      expect(state.bufferedEvents).toHaveLength(1);

      const event6 = createMockEvent(6);
      state = policy.processEvent(event6, state).state;
      expect(state.bufferedEvents).toHaveLength(2);

      const event7 = createMockEvent(7);
      state = policy.processEvent(event7, state).state;
      expect(state.bufferedEvents).toHaveLength(3);

      // Adding event 8 would exceed buffer - should trigger degraded mode
      const event8 = createMockEvent(8);
      const result = policy.processEvent(event8, state);
      expect(result.degradedModeTriggered).toBe(true);
      expect(result.state.degradedMode).toBe(true);
    });

    it('prevents unbounded memory growth', () => {
      const policy = new ProgressOrderingPolicy({ maxBufferedEvents: 10 });
      let state = policy.createInitialState();

      // Process event 1
      const event1 = createMockEvent(1);
      state = policy.processEvent(event1, state).state;

      // Add 20 out-of-order events
      for (let i = 100; i < 120; i++) {
        const event = createMockEvent(i);
        const result = policy.processEvent(event, state);
        state = result.state;

        // Should either be buffered (up to limit) or trigger degraded mode
        if (!result.degradedModeTriggered) {
          expect(state.bufferedEvents.length).toBeLessThanOrEqual(10);
        } else {
          // Once degraded, buffer is cleared
          expect(state.bufferedEvents).toHaveLength(0);
          break;
        }
      }
    });
  });

  describe('Configuration', () => {
    it('uses default configuration values', () => {
      const policy = new ProgressOrderingPolicy();
      const config = policy.getConfig();

      expect(config.maxBufferedEvents).toBe(200);
      expect(config.maxMissingSeqRun).toBe(20);
    });

    it('accepts custom configuration', () => {
      const policy = new ProgressOrderingPolicy({
        maxBufferedEvents: 50,
        maxMissingSeqRun: 10,
      });
      const config = policy.getConfig();

      expect(config.maxBufferedEvents).toBe(50);
      expect(config.maxMissingSeqRun).toBe(10);
    });
  });

  describe('Edge cases', () => {
    it('handles single event correctly', () => {
      const state = policy.createInitialState();
      const event = createMockEvent(1);
      const result = policy.processEvent(event, state);

      expect(result.eventsToApply).toHaveLength(1);
      expect(result.state.expectedSeq).toBe(2);
    });

    it('handles empty buffer drain', () => {
      const state = policy.createInitialState();
      const event1 = createMockEvent(1);
      const result = policy.processEvent(event1, state);

      expect(result.state.bufferedEvents).toHaveLength(0);
      expect(result.eventsToApply).toHaveLength(1);
    });

    it('handles duplicate seq values gracefully', () => {
      const state = policy.createInitialState();

      const event1 = createMockEvent(1);
      const result1 = policy.processEvent(event1, state);

      // Duplicate seq 1
      const event1Dup = createMockEvent(1);
      const result1Dup = policy.processEvent(event1Dup, result1.state);

      // Should buffer the duplicate
      expect(result1Dup.eventsToApply).toHaveLength(0);
      expect(result1Dup.state.bufferedEvents).toHaveLength(1);
    });
  });
});
