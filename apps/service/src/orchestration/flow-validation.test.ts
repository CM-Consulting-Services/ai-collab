// Flow validation tests for WBS 9.4

import { describe, it, expect } from 'vitest';
import { validateFlow } from './flow-validation.js';
import type { OrchestrationFlow } from './flow-types.js';

describe('flow-validation', () => {
  describe('validateFlow', () => {
    it('FE-VALID-EMPTY-1: rejects empty flow', () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [],
      };

      const result = validateFlow(flow);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('VALIDATION_ERROR');
        expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('at least one step');
      }
    });

    it('FE-VALID-DUP-1: rejects duplicate step IDs', () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step1', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const result = validateFlow(flow);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('VALIDATION_ERROR');
        expect((result as Extract<typeof result, { ok: false }>).error.message).toContain("Duplicate step ID 'step1'");
        expect((result as Extract<typeof result, { ok: false }>).error.details?.duplicateStepId).toBe('step1');
      }
    });

    it('FE-VALID-UNKNOWN-1: rejects unknown dependency reference', () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: ['nonexistent'] },
        ],
      };

      const result = validateFlow(flow);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('VALIDATION_ERROR');
        expect((result as Extract<typeof result, { ok: false }>).error.message).toContain("depends on unknown step 'nonexistent'");
        expect((result as Extract<typeof result, { ok: false }>).error.details?.stepId).toBe('step2');
        expect((result as Extract<typeof result, { ok: false }>).error.details?.unknownDependency).toBe('nonexistent');
      }
    });

    it('FE-VALID-SELF-1: rejects self-dependency', () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1'] },
        ],
      };

      const result = validateFlow(flow);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('VALIDATION_ERROR');
        expect((result as Extract<typeof result, { ok: false }>).error.message).toContain("cannot depend on itself");
        expect((result as Extract<typeof result, { ok: false }>).error.details?.stepId).toBe('step1');
      }
    });

    it('accepts valid flow with no dependencies', () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
        ],
      };

      const result = validateFlow(flow);

      expect(result.ok).toBe(true);
    });

    it('accepts valid flow with linear dependencies', () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1'] },
          { stepId: 'step3', artifactType: 'decision', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step2'] },
        ],
      };

      const result = validateFlow(flow);

      expect(result.ok).toBe(true);
    });

    it('accepts valid flow with complex dependencies', () => {
      const flow: OrchestrationFlow = {
        flowId: 'flow-1',
        sessionId: 'session-1',
        steps: [
          { stepId: 'step1', artifactType: 'plan', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step2', artifactType: 'critique', provider: { vendor: 'a', name: 'b' }, dependsOn: [] },
          { stepId: 'step3', artifactType: 'decision', provider: { vendor: 'a', name: 'b' }, dependsOn: ['step1', 'step2'] },
        ],
      };

      const result = validateFlow(flow);

      expect(result.ok).toBe(true);
    });
  });
});
