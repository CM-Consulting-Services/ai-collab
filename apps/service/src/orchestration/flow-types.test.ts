// Flow type tests for WBS 9.4.1

import { describe, it, expect } from 'vitest';
import { createCanonicalFlow } from './flow-types.js';
import type { OrchestrationFlow } from './flow-types.js';

describe('flow-types', () => {
  describe('createCanonicalFlow', () => {
    it('creates flow with correct structure', () => {
      const flowId = 'flow-123';
      const sessionId = 'session-456';
      const providerA = { vendor: 'anthropic', name: 'claude-3-5-sonnet-20241022' };
      const providerB = { vendor: 'openai', name: 'gpt-4' };

      const flow = createCanonicalFlow(flowId, sessionId, providerA, providerB);

      expect(flow.flowId).toBe(flowId);
      expect(flow.sessionId).toBe(sessionId);
      expect(flow.steps).toHaveLength(4);
    });

    it('creates canonical flow with correct step IDs', () => {
      const flow = createCanonicalFlow(
        'flow-1',
        'session-1',
        { vendor: 'anthropic', name: 'claude' },
        { vendor: 'openai', name: 'gpt' }
      );

      const stepIds = flow.steps.map(s => s.stepId);
      expect(stepIds).toEqual(['plan', 'critique', 'decision', 'patch']);
    });

    it('creates canonical flow with correct artifact types', () => {
      const flow = createCanonicalFlow(
        'flow-1',
        'session-1',
        { vendor: 'anthropic', name: 'claude' },
        { vendor: 'openai', name: 'gpt' }
      );

      const artifactTypes = flow.steps.map(s => s.artifactType);
      expect(artifactTypes).toEqual(['plan', 'critique', 'decision', 'patch']);
    });

    it('creates canonical flow with correct dependencies', () => {
      const flow = createCanonicalFlow(
        'flow-1',
        'session-1',
        { vendor: 'anthropic', name: 'claude' },
        { vendor: 'openai', name: 'gpt' }
      );

      // Plan has no dependencies
      expect(flow.steps[0].dependsOn).toEqual([]);
      // Critique depends on plan
      expect(flow.steps[1].dependsOn).toEqual(['plan']);
      // Decision depends on critique
      expect(flow.steps[2].dependsOn).toEqual(['critique']);
      // Patch depends on decision
      expect(flow.steps[3].dependsOn).toEqual(['decision']);
    });

    it('assigns providerA to plan, decision, and patch', () => {
      const providerA = { vendor: 'anthropic', name: 'claude' };
      const providerB = { vendor: 'openai', name: 'gpt' };

      const flow = createCanonicalFlow('f', 's', providerA, providerB);

      expect(flow.steps[0].provider).toEqual(providerA); // plan
      expect(flow.steps[2].provider).toEqual(providerA); // decision
      expect(flow.steps[3].provider).toEqual(providerA); // patch
    });

    it('assigns providerB to critique', () => {
      const providerA = { vendor: 'anthropic', name: 'claude' };
      const providerB = { vendor: 'openai', name: 'gpt' };

      const flow = createCanonicalFlow('f', 's', providerA, providerB);

      expect(flow.steps[1].provider).toEqual(providerB); // critique
    });
  });
});
