/**
 * Tests for Progress Event Handler
 *
 * WBS 13.2.2 - Part 2
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ProgressEventHandler, mapPhaseToBucket } from './progress-event-handler';
import type { OrchestrationStreamEventType } from '@ai-collab/protocol';

describe('ProgressEventHandler', () => {
  let handler: ProgressEventHandler;

  beforeEach(() => {
    handler = new ProgressEventHandler();
  });

  const createProgressEvent = (
    seq: number,
    phase: string,
    message: string
  ): OrchestrationStreamEventType => ({
    kind: 'progress',
    seq,
    ts: new Date().toISOString(),
    flowId: 'flow-123',
    sessionId: 'session-456',
    data: { phase, message },
  });

  const createArtifactEvent = (
    seq: number,
    artifactType: string
  ): OrchestrationStreamEventType => ({
    kind: 'artifact',
    seq,
    ts: new Date().toISOString(),
    flowId: 'flow-123',
    sessionId: 'session-456',
    data: {
      artifactId: `artifact-${seq}`,
      artifactType,
    },
  });

  const createErrorEvent = (seq: number, errorCode: string): OrchestrationStreamEventType => ({
    kind: 'error',
    seq,
    ts: new Date().toISOString(),
    flowId: 'flow-123',
    sessionId: 'session-456',
    data: {
      errorCode,
      message: 'Test error',
    },
  });

  const createDoneEvent = (seq: number, success: boolean): OrchestrationStreamEventType => ({
    kind: 'done',
    seq,
    ts: new Date().toISOString(),
    flowId: 'flow-123',
    sessionId: 'session-456',
    data: { success },
  });

  const createHeartbeatEvent = (seq: number): OrchestrationStreamEventType => ({
    kind: 'heartbeat',
    seq,
    ts: new Date().toISOString(),
    flowId: 'flow-123',
    sessionId: 'session-456',
    data: {},
  });

  describe('PROG-13.2-PHASE-1: Known phase prefixes', () => {
    it('maps plan.* phases to plan bucket', () => {
      expect(mapPhaseToBucket('plan.generate')).toBe('plan');
      expect(mapPhaseToBucket('plan.validate')).toBe('plan');
      expect(mapPhaseToBucket('plan.format')).toBe('plan');
    });

    it('maps critique.* phases to critique bucket', () => {
      expect(mapPhaseToBucket('critique.analyze')).toBe('critique');
      expect(mapPhaseToBucket('critique.evaluate')).toBe('critique');
    });

    it('maps decision.* phases to decision bucket', () => {
      expect(mapPhaseToBucket('decision.evaluate')).toBe('decision');
      expect(mapPhaseToBucket('decision.finalize')).toBe('decision');
    });

    it('maps patch.* phases to patch bucket', () => {
      expect(mapPhaseToBucket('patch.generate')).toBe('patch');
      expect(mapPhaseToBucket('patch.apply')).toBe('patch');
      expect(mapPhaseToBucket('patch.validate')).toBe('patch');
    });
  });

  describe('PROG-13.2-PHASE-2: Unknown phases to unclassified', () => {
    it('maps unknown phases to unclassified bucket', () => {
      expect(mapPhaseToBucket('unknown.phase')).toBe('unclassified');
      expect(mapPhaseToBucket('metadata.processing')).toBe('unclassified');
      expect(mapPhaseToBucket('custom.step')).toBe('unclassified');
    });

    it('treats unclassified as first-class bucket', () => {
      const state = handler.createInitialState();
      expect(state.buckets.unclassified).toBeDefined();
      expect(state.buckets.unclassified.artifactObserved).toBe(false);
    });
  });

  describe('PROG-13.2-SSE-1: Mock events update view state', () => {
    it('updates bucket status on progress event', () => {
      let state = handler.createInitialState();

      const event = createProgressEvent(1, 'plan.generate', 'Generating plan');
      const result = handler.handleEvent(event, state);
      state = result.state;

      expect(state.flowState).toBe('running');
      expect(state.buckets.plan.latestProgressPhase).toBe('plan.generate');
      expect(state.buckets.plan.latestProgressMessage).toBe('Generating plan');
      expect(state.activeBucket).toBe('plan');
    });

    it('tracks artifact observation', () => {
      let state = handler.createInitialState();

      // Progress event
      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating plan');
      state = handler.handleEvent(progressEvent, state).state;

      // Artifact event
      const artifactEvent = createArtifactEvent(2, 'plan');
      state = handler.handleEvent(artifactEvent, state).state;

      expect(state.buckets.plan.artifactObserved).toBe(true);
      expect(state.buckets.plan.artifactDetails?.artifactType).toBe('plan');
    });

    it('tracks error observation', () => {
      let state = handler.createInitialState();

      // Progress event (sets active bucket)
      const progressEvent = createProgressEvent(1, 'critique.analyze', 'Analyzing');
      state = handler.handleEvent(progressEvent, state).state;

      // Error event (associated with active bucket)
      const errorEvent = createErrorEvent(2, 'INTERNAL_ERROR');
      state = handler.handleEvent(errorEvent, state).state;

      expect(state.buckets.critique.errorObserved).toBe(true);
      expect(state.buckets.critique.errorDetails?.errorCode).toBe('INTERNAL_ERROR');
    });
  });

  describe('PROG-13.2-HB-1: Heartbeat silent', () => {
    it('does not update visible state on heartbeat', () => {
      let state = handler.createInitialState();

      const heartbeat = createHeartbeatEvent(1);
      state = handler.handleEvent(heartbeat, state).state;

      // Flow state remains initializing (heartbeat doesn't transition to running)
      expect(state.flowState).toBe('initializing');
      expect(state.eventsProcessed).toBe(1);
    });

    it('heartbeat does not affect bucket status', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      const heartbeat = createHeartbeatEvent(2);
      state = handler.handleEvent(heartbeat, state).state;

      // Bucket state unchanged
      expect(state.buckets.plan.latestProgressPhase).toBe('plan.generate');
      expect(state.activeBucket).toBe('plan');
    });
  });

  describe('PROG-13.2-DONE-1: Completion = done.success true', () => {
    it('transitions to completed when done.success is true', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      const doneEvent = createDoneEvent(2, true);
      state = handler.handleEvent(doneEvent, state).state;

      expect(state.flowState).toBe('completed');
      expect(state.doneObserved).toBe(true);
      expect(state.doneSuccess).toBe(true);
    });

    it('completes even if no artifacts observed', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      // Done without any artifact events
      const doneEvent = createDoneEvent(2, true);
      state = handler.handleEvent(doneEvent, state).state;

      expect(state.flowState).toBe('completed');
      expect(state.buckets.plan.artifactObserved).toBe(false);
    });
  });

  describe('PROG-13.2-PARTIAL-1: Partial completion shows artifacts', () => {
    it('transitions to partial when done.success=false and artifacts exist', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      const artifactEvent = createArtifactEvent(2, 'plan');
      state = handler.handleEvent(artifactEvent, state).state;

      const doneEvent = createDoneEvent(3, false); // success=false
      state = handler.handleEvent(doneEvent, state).state;

      expect(state.flowState).toBe('partial');
      expect(state.buckets.plan.artifactObserved).toBe(true);
    });

    it('transitions to failed when done.success=false and no artifacts', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      const doneEvent = createDoneEvent(2, false); // success=false, no artifacts
      state = handler.handleEvent(doneEvent, state).state;

      expect(state.flowState).toBe('failed');
      expect(state.buckets.plan.artifactObserved).toBe(false);
    });
  });

  describe('PROG-13.2-DERIVED-1: Bucket labeled artifact observed only if artifact event received', () => {
    it('does not mark artifact observed without artifact event', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      expect(state.buckets.plan.artifactObserved).toBe(false);
    });

    it('marks artifact observed only after artifact event', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;
      expect(state.buckets.plan.artifactObserved).toBe(false);

      const artifactEvent = createArtifactEvent(2, 'plan');
      state = handler.handleEvent(artifactEvent, state).state;
      expect(state.buckets.plan.artifactObserved).toBe(true);
    });
  });

  describe('PROG-13.2-DERIVED-2: No artifact observed at completion', () => {
    it('shows no artifact observed when done and no artifact event', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      const doneEvent = createDoneEvent(2, true);
      state = handler.handleEvent(doneEvent, state).state;

      expect(state.doneObserved).toBe(true);
      expect(state.buckets.plan.artifactObserved).toBe(false);
      expect(state.flowState).toBe('completed'); // Still completed
    });
  });

  describe('PROG-13.2-INIT-1: Artifact event before progress event', () => {
    it('transitions to running on first non-heartbeat event', () => {
      let state = handler.createInitialState();

      // Artifact event arrives first
      const artifactEvent = createArtifactEvent(1, 'plan');
      state = handler.handleEvent(artifactEvent, state).state;

      expect(state.flowState).toBe('running');
      expect(state.buckets.plan.artifactObserved).toBe(true);
    });
  });

  describe('PROG-13.2-ERR-2: Error events display without breaking UI', () => {
    it('continues processing after error event', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      const errorEvent = createErrorEvent(2, 'PROVIDER_UNAVAILABLE');
      state = handler.handleEvent(errorEvent, state).state;

      expect(state.buckets.plan.errorObserved).toBe(true);
      expect(state.flowState).toBe('running'); // Still running

      // Can still receive more events
      const nextProgress = createProgressEvent(3, 'plan.validate', 'Validating');
      state = handler.handleEvent(nextProgress, state).state;

      expect(state.buckets.plan.latestProgressMessage).toBe('Validating');
    });
  });

  describe('PROG-13.2-DONE-2: Multiple done events', () => {
    it('ignores done events in terminal states', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      const doneEvent1 = createDoneEvent(2, true);
      state = handler.handleEvent(doneEvent1, state).state;
      expect(state.flowState).toBe('completed');

      // Second done event ignored
      const doneEvent2 = createDoneEvent(3, false);
      state = handler.handleEvent(doneEvent2, state).state;
      expect(state.flowState).toBe('completed'); // Unchanged
      expect(state.doneSuccess).toBe(true); // Original value
    });
  });

  describe('Stream error handling', () => {
    it('transitions to disconnected on stream error', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      state = handler.handleStreamError(state);
      expect(state.flowState).toBe('disconnected');
    });

    it('does not change terminal state on stream error', () => {
      let state = handler.createInitialState();

      const progressEvent = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(progressEvent, state).state;

      const doneEvent = createDoneEvent(2, true);
      state = handler.handleEvent(doneEvent, state).state;
      expect(state.flowState).toBe('completed');

      // Stream error after completion - no change
      state = handler.handleStreamError(state);
      expect(state.flowState).toBe('completed');
    });
  });

  describe('Multiple bucket tracking', () => {
    it('tracks status across multiple buckets', () => {
      let state = handler.createInitialState();

      // Plan bucket
      const planProgress = createProgressEvent(1, 'plan.generate', 'Generating plan');
      state = handler.handleEvent(planProgress, state).state;

      const planArtifact = createArtifactEvent(2, 'plan');
      state = handler.handleEvent(planArtifact, state).state;

      // Critique bucket
      const critiqueProgress = createProgressEvent(3, 'critique.analyze', 'Analyzing');
      state = handler.handleEvent(critiqueProgress, state).state;

      const critiqueArtifact = createArtifactEvent(4, 'critique');
      state = handler.handleEvent(critiqueArtifact, state).state;

      expect(state.buckets.plan.artifactObserved).toBe(true);
      expect(state.buckets.plan.latestProgressMessage).toBe('Generating plan');

      expect(state.buckets.critique.artifactObserved).toBe(true);
      expect(state.buckets.critique.latestProgressMessage).toBe('Analyzing');

      expect(state.activeBucket).toBe('critique');
    });
  });

  describe('Initial state', () => {
    it('creates correct initial state', () => {
      const state = handler.createInitialState();

      expect(state.flowState).toBe('initializing');
      expect(state.doneObserved).toBe(false);
      expect(state.eventsProcessed).toBe(0);
      expect(state.activeBucket).toBeUndefined();

      // All buckets initialized
      expect(state.buckets.plan.artifactObserved).toBe(false);
      expect(state.buckets.critique.artifactObserved).toBe(false);
      expect(state.buckets.decision.artifactObserved).toBe(false);
      expect(state.buckets.patch.artifactObserved).toBe(false);
      expect(state.buckets.unclassified.artifactObserved).toBe(false);
    });
  });

  describe('Event counting', () => {
    it('increments eventsProcessed counter', () => {
      let state = handler.createInitialState();
      expect(state.eventsProcessed).toBe(0);

      const event1 = createProgressEvent(1, 'plan.generate', 'Generating');
      state = handler.handleEvent(event1, state).state;
      expect(state.eventsProcessed).toBe(1);

      const event2 = createArtifactEvent(2, 'plan');
      state = handler.handleEvent(event2, state).state;
      expect(state.eventsProcessed).toBe(2);

      const event3 = createHeartbeatEvent(3);
      state = handler.handleEvent(event3, state).state;
      expect(state.eventsProcessed).toBe(3);
    });
  });
});
