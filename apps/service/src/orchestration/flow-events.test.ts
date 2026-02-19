// Flow event tests for WBS 9.4.3

import { describe, it, expect } from 'vitest';
import { createFlowEvent } from './flow-events.js';

describe('flow-events', () => {
  describe('createFlowEvent', () => {
    it('FPE-CREATE-1: creates event with required fields', () => {
      const event = createFlowEvent('flow.started', 'flow-123');

      expect(event.type).toBe('flow.started');
      expect(event.flowId).toBe('flow-123');
      expect(event.timestamp).toBeInstanceOf(Date);
    });

    it('FPE-EMIT-1: creates step event with step details', () => {
      const event = createFlowEvent('step.started', 'flow-123', {
        stepId: 'plan',
        artifactType: 'plan',
      });

      expect(event.type).toBe('step.started');
      expect(event.flowId).toBe('flow-123');
      expect(event.stepId).toBe('plan');
      expect(event.artifactType).toBe('plan');
    });

    it('creates event with details', () => {
      const event = createFlowEvent('step.failed', 'flow-123', {
        stepId: 'critique',
        details: { error: 'Provider timeout' },
      });

      expect(event.type).toBe('step.failed');
      expect(event.details).toEqual({ error: 'Provider timeout' });
    });

    it('creates event with minimal options', () => {
      const event = createFlowEvent('flow.completed', 'flow-123', {});

      expect(event.type).toBe('flow.completed');
      expect(event.flowId).toBe('flow-123');
      expect(event.stepId).toBeUndefined();
      expect(event.artifactType).toBeUndefined();
    });

    it('creates event without options parameter', () => {
      const event = createFlowEvent('flow.cancelled', 'flow-456');

      expect(event.type).toBe('flow.cancelled');
      expect(event.flowId).toBe('flow-456');
      expect(event.stepId).toBeUndefined();
    });

    it('event timestamps are chronologically ordered', () => {
      const event1 = createFlowEvent('flow.started', 'flow-1');
      const event2 = createFlowEvent('step.started', 'flow-1');
      const event3 = createFlowEvent('step.completed', 'flow-1');

      // Timestamps should be in order or equal (if executed fast enough)
      expect(event2.timestamp.getTime()).toBeGreaterThanOrEqual(event1.timestamp.getTime());
      expect(event3.timestamp.getTime()).toBeGreaterThanOrEqual(event2.timestamp.getTime());
    });
  });
});
