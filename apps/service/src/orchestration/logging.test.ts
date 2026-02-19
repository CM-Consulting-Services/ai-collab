// apps/service/src/orchestration/logging.test.ts
// WBS 9.6.3: Orchestration logging tests with content redaction verification

import { describe, it, expect } from 'vitest';
import {
  createFlowStartEvent,
  createStepStartEvent,
  createStepCompletedEvent,
  createStepFailedEvent,
  createFlowCompletedEvent,
  createFlowFailedEvent,
  createFlowCancelledEvent,
  noopOrchestrationLogger,
  type OrchestrationLogger,
  type OrchestrationEvent,
} from './logging.js';

describe('WBS 9.6.3: Orchestration Logging', () => {
  describe('Event Builders', () => {
    it('LOG-BUILDER-1: createFlowStartEvent produces correct event structure', () => {
      const event = createFlowStartEvent(
        'session-1',
        'flow-1',
        '2024-01-01T00:00:00.000Z',
      );

      expect(event).toEqual({
        event: 'flow_started',
        sessionId: 'session-1',
        flowId: 'flow-1',
        timestamp: '2024-01-01T00:00:00.000Z',
      });
    });

    it('LOG-BUILDER-2: createStepStartEvent produces correct event structure', () => {
      const event = createStepStartEvent(
        'session-1',
        'flow-1',
        'step-1',
        'plan',
        '2024-01-01T00:00:00.000Z',
      );

      expect(event).toEqual({
        event: 'step_started',
        sessionId: 'session-1',
        flowId: 'flow-1',
        stepId: 'step-1',
        stepType: 'plan',
        timestamp: '2024-01-01T00:00:00.000Z',
      });
    });

    it('LOG-BUILDER-3: createStepCompletedEvent produces correct event structure', () => {
      const event = createStepCompletedEvent(
        'session-1',
        'flow-1',
        'step-1',
        'artifact-1',
        'plan',
        '2024-01-01T00:00:00.000Z',
      );

      expect(event).toEqual({
        event: 'step_completed',
        sessionId: 'session-1',
        flowId: 'flow-1',
        stepId: 'step-1',
        artifactId: 'artifact-1',
        artifactType: 'plan',
        timestamp: '2024-01-01T00:00:00.000Z',
      });
    });

    it('LOG-BUILDER-4: createStepFailedEvent produces correct event structure with ErrorCode', () => {
      const event = createStepFailedEvent(
        'session-1',
        'flow-1',
        'step-1',
        'VALIDATION_ERROR',
        '2024-01-01T00:00:00.000Z',
      );

      expect(event).toEqual({
        event: 'step_failed',
        sessionId: 'session-1',
        flowId: 'flow-1',
        stepId: 'step-1',
        errorCode: 'VALIDATION_ERROR',
        timestamp: '2024-01-01T00:00:00.000Z',
      });
    });

    it('LOG-BUILDER-5: createFlowCompletedEvent produces correct event structure', () => {
      const event = createFlowCompletedEvent(
        'session-1',
        'flow-1',
        4,
        5000,
        '2024-01-01T00:00:00.000Z',
      );

      expect(event).toEqual({
        event: 'flow_completed',
        sessionId: 'session-1',
        flowId: 'flow-1',
        artifactCount: 4,
        durationMs: 5000,
        timestamp: '2024-01-01T00:00:00.000Z',
      });
    });

    it('LOG-BUILDER-6: createFlowFailedEvent produces correct event structure with ErrorCode', () => {
      const event = createFlowFailedEvent(
        'session-1',
        'flow-1',
        'INTERNAL_ERROR',
        2,
        3000,
        '2024-01-01T00:00:00.000Z',
      );

      expect(event).toEqual({
        event: 'flow_failed',
        sessionId: 'session-1',
        flowId: 'flow-1',
        errorCode: 'INTERNAL_ERROR',
        completedSteps: 2,
        durationMs: 3000,
        timestamp: '2024-01-01T00:00:00.000Z',
      });
    });

    it('LOG-BUILDER-7: createFlowCancelledEvent produces correct event structure', () => {
      const event = createFlowCancelledEvent(
        'session-1',
        'flow-1',
        1,
        '2024-01-01T00:00:00.000Z',
      );

      expect(event).toEqual({
        event: 'flow_cancelled',
        sessionId: 'session-1',
        flowId: 'flow-1',
        completedSteps: 1,
        timestamp: '2024-01-01T00:00:00.000Z',
      });
    });
  });

  describe('Content Redaction (LOG-REDACT-1)', () => {
    it('LOG-REDACT-1: Event structures never contain content fields', () => {
      const events: OrchestrationEvent[] = [
        createFlowStartEvent('session-1', 'flow-1', '2024-01-01T00:00:00.000Z'),
        createStepStartEvent('session-1', 'flow-1', 'step-1', 'plan', '2024-01-01T00:00:00.000Z'),
        createStepCompletedEvent('session-1', 'flow-1', 'step-1', 'artifact-1', 'plan', '2024-01-01T00:00:00.000Z'),
        createStepFailedEvent('session-1', 'flow-1', 'step-1', 'VALIDATION_ERROR', '2024-01-01T00:00:00.000Z'),
        createFlowCompletedEvent('session-1', 'flow-1', 4, 5000, '2024-01-01T00:00:00.000Z'),
        createFlowFailedEvent('session-1', 'flow-1', 'INTERNAL_ERROR', 2, 3000, '2024-01-01T00:00:00.000Z'),
        createFlowCancelledEvent('session-1', 'flow-1', 1, '2024-01-01T00:00:00.000Z'),
      ];

      // Serialize all events to JSON and verify no content fields present
      const serialized = JSON.stringify(events);

      // Forbidden content field patterns
      const forbiddenPatterns = [
        'prompt',
        'prompts',
        'output',
        'outputs',
        'content',
        'workspace',
        'files',
        'text',
        'message', // Note: error messages in ServiceError are OK, but not model messages
        'response',
        'input',
      ];

      // Check that event keys don't include forbidden patterns (case-sensitive)
      // We only check the JSON keys, not all string occurrences (e.g., "plan" is OK in stepType)
      const eventKeys = events.flatMap(e => Object.keys(e));

      for (const pattern of forbiddenPatterns) {
        expect(eventKeys).not.toContain(pattern);
        expect(eventKeys).not.toContain(pattern.toUpperCase());
      }

      // Verify only allowed fields present
      const allowedFields = new Set([
        'event',
        'sessionId',
        'flowId',
        'stepId',
        'stepType',
        'artifactId',
        'artifactType',
        'errorCode',
        'artifactCount',
        'completedSteps',
        'durationMs',
        'timestamp',
      ]);

      for (const event of events) {
        for (const key of Object.keys(event)) {
          expect(allowedFields.has(key)).toBe(true);
        }
      }
    });

    it('LOG-REDACT-2: No model prompt content in any event', () => {
      // Simulate realistic scenario: step execution with model interaction
      const stepId = 'step-with-model-interaction';
      const sessionId = 'session-with-prompts';
      const flowId = 'flow-with-model-calls';

      // Even if we have model prompt data in our test, events should not contain it
      const modelPrompt = 'Generate a detailed plan for implementing feature X';
      const modelResponse = 'Here is a comprehensive plan...';

      // Create events (should never include prompt/response)
      const startEvent = createStepStartEvent(sessionId, flowId, stepId, 'plan', '2024-01-01T00:00:00.000Z');
      const completeEvent = createStepCompletedEvent(sessionId, flowId, stepId, 'artifact-1', 'plan', '2024-01-01T00:01:00.000Z');

      const startJson = JSON.stringify(startEvent);
      const completeJson = JSON.stringify(completeEvent);

      expect(startJson).not.toContain(modelPrompt);
      expect(startJson).not.toContain(modelResponse);
      expect(completeJson).not.toContain(modelPrompt);
      expect(completeJson).not.toContain(modelResponse);
    });

    it('LOG-REDACT-3: No workspace file content in any event', () => {
      // Simulate scenario with workspace file content
      const workspaceContent = 'function processData(input) { return input.map(x => x * 2); }';
      const fileList = ['src/index.ts', 'src/utils.ts', 'package.json'];

      const startEvent = createStepStartEvent('session-1', 'flow-1', 'step-1', 'patch', '2024-01-01T00:00:00.000Z');
      const completeEvent = createStepCompletedEvent('session-1', 'flow-1', 'step-1', 'artifact-1', 'patch', '2024-01-01T00:01:00.000Z');

      const startJson = JSON.stringify(startEvent);
      const completeJson = JSON.stringify(completeEvent);

      expect(startJson).not.toContain(workspaceContent);
      expect(completeJson).not.toContain(workspaceContent);
      expect(startJson).not.toContain(fileList[0]);
      expect(completeJson).not.toContain(fileList[0]);
    });

    it('LOG-REDACT-4: Only IDs, types, counts, timings, and ErrorCode present', () => {
      const failedEvent = createStepFailedEvent('session-1', 'flow-1', 'step-1', 'VALIDATION_ERROR', '2024-01-01T00:00:00.000Z');

      // Verify exact shape
      expect(Object.keys(failedEvent).sort()).toEqual([
        'event',
        'sessionId',
        'flowId',
        'stepId',
        'errorCode',
        'timestamp',
      ].sort());

      // Verify ErrorCode is from protocol enum, not arbitrary string
      expect(['VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT', 'INTERNAL_ERROR', 'SESSION_CLOSED', 'REFERENCE_INVALID', 'VERSION_CONFLICT']).toContain(failedEvent.errorCode);
    });
  });

  describe('OrchestrationLogger Interface (Law 3 Dependency Inversion)', () => {
    it('LOG-INTERFACE-1: OrchestrationLogger interface accepts all event types', () => {
      const capturedEvents: OrchestrationEvent[] = [];

      const testLogger: OrchestrationLogger = {
        logEvent: (event) => {
          capturedEvents.push(event);
        },
      };

      // Log all event types
      testLogger.logEvent(createFlowStartEvent('s1', 'f1', '2024-01-01T00:00:00.000Z'));
      testLogger.logEvent(createStepStartEvent('s1', 'f1', 'st1', 'plan', '2024-01-01T00:00:01.000Z'));
      testLogger.logEvent(createStepCompletedEvent('s1', 'f1', 'st1', 'a1', 'plan', '2024-01-01T00:00:02.000Z'));
      testLogger.logEvent(createStepFailedEvent('s1', 'f1', 'st2', 'VALIDATION_ERROR', '2024-01-01T00:00:03.000Z'));
      testLogger.logEvent(createFlowCompletedEvent('s1', 'f1', 4, 5000, '2024-01-01T00:00:04.000Z'));
      testLogger.logEvent(createFlowFailedEvent('s1', 'f1', 'INTERNAL_ERROR', 2, 3000, '2024-01-01T00:00:05.000Z'));
      testLogger.logEvent(createFlowCancelledEvent('s1', 'f1', 1, '2024-01-01T00:00:06.000Z'));

      expect(capturedEvents).toHaveLength(7);
      expect(capturedEvents[0].event).toBe('flow_started');
      expect(capturedEvents[1].event).toBe('step_started');
      expect(capturedEvents[2].event).toBe('step_completed');
      expect(capturedEvents[3].event).toBe('step_failed');
      expect(capturedEvents[4].event).toBe('flow_completed');
      expect(capturedEvents[5].event).toBe('flow_failed');
      expect(capturedEvents[6].event).toBe('flow_cancelled');
    });

    it('LOG-INTERFACE-2: noopOrchestrationLogger never throws', () => {
      expect(() => {
        noopOrchestrationLogger.logEvent(createFlowStartEvent('s1', 'f1', '2024-01-01T00:00:00.000Z'));
        noopOrchestrationLogger.logEvent(createStepStartEvent('s1', 'f1', 'st1', 'plan', '2024-01-01T00:00:01.000Z'));
        noopOrchestrationLogger.logEvent(createFlowCompletedEvent('s1', 'f1', 4, 5000, '2024-01-01T00:00:02.000Z'));
      }).not.toThrow();
    });

    it('LOG-INTERFACE-3: Custom logger implementations can process events', () => {
      const eventCounts: Record<string, number> = {};

      const countingLogger: OrchestrationLogger = {
        logEvent: (event) => {
          eventCounts[event.event] = (eventCounts[event.event] || 0) + 1;
        },
      };

      countingLogger.logEvent(createFlowStartEvent('s1', 'f1', '2024-01-01T00:00:00.000Z'));
      countingLogger.logEvent(createStepStartEvent('s1', 'f1', 'st1', 'plan', '2024-01-01T00:00:01.000Z'));
      countingLogger.logEvent(createStepStartEvent('s1', 'f1', 'st2', 'critique', '2024-01-01T00:00:02.000Z'));
      countingLogger.logEvent(createFlowCompletedEvent('s1', 'f1', 2, 2000, '2024-01-01T00:00:03.000Z'));

      expect(eventCounts).toEqual({
        'flow_started': 1,
        'step_started': 2,
        'flow_completed': 1,
      });
    });
  });

  describe('ErrorCode Type Safety (LOG-ERRORCODE-1)', () => {
    it('LOG-ERRORCODE-1: stepFailed and flowFailed use ErrorCodeType from protocol', () => {
      // Valid error codes from protocol
      const validCodes: Array<'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT' | 'INTERNAL_ERROR' | 'SESSION_CLOSED' | 'REFERENCE_INVALID' | 'VERSION_CONFLICT'> = [
        'VALIDATION_ERROR',
        'NOT_FOUND',
        'CONFLICT',
        'INTERNAL_ERROR',
        'SESSION_CLOSED',
        'REFERENCE_INVALID',
        'VERSION_CONFLICT',
      ];

      for (const code of validCodes) {
        const stepFailedEvent = createStepFailedEvent('s1', 'f1', 'st1', code, '2024-01-01T00:00:00.000Z');
        expect(stepFailedEvent.errorCode).toBe(code);

        const flowFailedEvent = createFlowFailedEvent('s1', 'f1', code, 2, 3000, '2024-01-01T00:00:00.000Z');
        expect(flowFailedEvent.errorCode).toBe(code);
      }
    });

    // TypeScript compilation enforces that invalid error codes cannot be passed.
    // This test documents that enforcement (compile-time check, not runtime).
    it('LOG-ERRORCODE-2: TypeScript prevents invalid error codes (compile-time check)', () => {
      // If this compiles, TypeScript is enforcing ErrorCodeType
      const event = createStepFailedEvent('s1', 'f1', 'st1', 'VALIDATION_ERROR', '2024-01-01T00:00:00.000Z');
      expect(event.errorCode).toBe('VALIDATION_ERROR');

      // The following would fail TypeScript compilation:
      // const invalidEvent = createStepFailedEvent('s1', 'f1', 'st1', 'INVALID_CODE', '2024-01-01T00:00:00.000Z');
    });
  });

  describe('Event Immutability (LOG-IMMUTABLE-1)', () => {
    it('LOG-IMMUTABLE-1: Event objects are readonly (structural enforcement)', () => {
      const event = createFlowStartEvent('session-1', 'flow-1', '2024-01-01T00:00:00.000Z');

      // TypeScript enforces readonly at compile time.
      // Runtime enforcement would require Object.freeze, but that's not necessary for our use case.
      // We document that the type system prevents mutation.

      expect(event.sessionId).toBe('session-1');
      expect(event.flowId).toBe('flow-1');

      // Attempting to modify would fail TypeScript compilation:
      // event.sessionId = 'modified'; // Error: Cannot assign to 'sessionId' because it is a read-only property
    });

    it('LOG-IMMUTABLE-2: Pure event builders do not mutate inputs', () => {
      const sessionId = 'session-1';
      const flowId = 'flow-1';
      const timestamp = '2024-01-01T00:00:00.000Z';

      const event1 = createFlowStartEvent(sessionId, flowId, timestamp);
      const event2 = createFlowStartEvent(sessionId, flowId, timestamp);

      // Pure functions produce identical output for identical input
      expect(event1).toEqual(event2);
      expect(event1).not.toBe(event2); // Different object instances

      // Original values unchanged
      expect(sessionId).toBe('session-1');
      expect(flowId).toBe('flow-1');
      expect(timestamp).toBe('2024-01-01T00:00:00.000Z');
    });
  });
});
