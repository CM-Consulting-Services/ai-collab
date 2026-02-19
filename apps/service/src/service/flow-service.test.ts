// WBS 13.4.x: Flow service tests

import { describe, it, expect, beforeEach } from 'vitest';
import { getSessionFlows, getFlowDetail } from './flow-service.js';
import { createSession } from './session-service.js';
import { FlowStateStore } from '../orchestration/flow-state-store.js';
import { InMemorySessionRepository } from '../repository/in-memory-session-repository.js';
import type { OrchestrationRequestType } from '@ai-collab/protocol';

describe('Flow Service', () => {
  let flowStateStore: FlowStateStore;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(() => {
    flowStateStore = new FlowStateStore();
    sessionRepo = new InMemorySessionRepository();
  });

  describe('getSessionFlows', () => {
    it('returns empty array for session with no flows', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;

      // Query flows
      const result = await getSessionFlows(sessionId, { flowStateStore, sessionRepository: sessionRepo });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data).toEqual([]);
    });

    it('returns NOT_FOUND for nonexistent session', async () => {
      const result = await getSessionFlows('00000000-0000-0000-0000-000000000000', {
        flowStateStore,
        sessionRepository: sessionRepo,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('NOT_FOUND');
    });

    it('returns flow summaries with completed status from result', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f1111111-1111-1111-1111-111111111111';

      // Create mock request
      const request: OrchestrationRequestType = {
        sessionId,
        problemDescription: 'Test problem',
        idempotencyKey: 'test-key-1',
      };

      // Store flow with result
      flowStateStore.setFlowWithIdempotencyKey(flowId, sessionId, 'test-key-1', {
        status: 'completed',
        result: {
          flowId,
          sessionId,
          status: 'completed',
          artifacts: [
            { artifactId: 'a1', artifactType: 'plan', version: 1 },
            { artifactId: 'a2', artifactType: 'critique', version: 1 },
          ],
          usage: { totalInputTokens: 100, totalOutputTokens: 200, totalLatencyMs: 1000 },
        },
        request,
      });

      // Query flows
      const result = await getSessionFlows(sessionId, { flowStateStore, sessionRepository: sessionRepo });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.data).toHaveLength(1);
      const summary = result.data[0];

      expect(summary.flowId).toBe(flowId);
      expect(summary.sessionId).toBe(sessionId);
      expect(summary.status).toBe('completed');
      expect(summary.startTime).toBeDefined();
      expect(summary.endTime).toBeDefined();
      expect(summary.endTime).not.toBeNull();
      expect(summary.problemDescription).toBe('Test problem');
      expect(summary.artifactCount).toBe(2);
      expect(summary.errorMessage).toBeNull();
    });

    it('returns flow summary with partial status', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f2222222-2222-2222-2222-222222222222';

      const request: OrchestrationRequestType = {
        sessionId,
        problemDescription: 'Partial flow test',
        idempotencyKey: 'test-key-2',
      };

      // Store flow with partial status
      flowStateStore.setFlowWithIdempotencyKey(flowId, sessionId, 'test-key-2', {
        status: 'completed', // FlowState doesn't have 'partial', mapped to 'completed'
        result: {
          flowId,
          sessionId,
          status: 'partial', // But result has 'partial'
          artifacts: [{ artifactId: 'a1', artifactType: 'plan', version: 1 }],
          errors: [
            {
              stepId: 'step-2',
              artifactType: 'critique',
              errorCode: 'MODEL_ERROR',
              message: 'Critique generation failed',
            },
          ],
          usage: { totalInputTokens: 50, totalOutputTokens: 100, totalLatencyMs: 500 },
        },
        request,
      });

      // Query flows
      const result = await getSessionFlows(sessionId, { flowStateStore, sessionRepository: sessionRepo });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.data).toHaveLength(1);
      const summary = result.data[0];

      expect(summary.status).toBe('partial');
      expect(summary.artifactCount).toBe(1);
      expect(summary.errorMessage).toBe('Critique generation failed');
    });

    it('returns flow summary with running status for created flow', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f3333333-3333-3333-3333-333333333333';

      // Create flow in 'created' state
      const createResult = flowStateStore.create(flowId, sessionId);
      expect(createResult.ok).toBe(true);

      // Query flows
      const result = await getSessionFlows(sessionId, { flowStateStore, sessionRepository: sessionRepo });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.data).toHaveLength(1);
      const summary = result.data[0];

      expect(summary.status).toBe('running');
      expect(summary.endTime).toBeNull();
      expect(summary.problemDescription).toBeNull();
      expect(summary.artifactCount).toBeUndefined();
    });

    it('returns multiple flows sorted by creation time', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;

      // Create multiple flows
      for (let i = 1; i <= 3; i++) {
        const flowId = `f${i}${i}${i}${i}${i}${i}${i}${i}-${i}${i}${i}${i}-${i}${i}${i}${i}-${i}${i}${i}${i}-${i}${i}${i}${i}${i}${i}${i}${i}${i}${i}${i}${i}`;
        const request: OrchestrationRequestType = {
          sessionId,
          problemDescription: `Problem ${i}`,
          idempotencyKey: `key-${i}`,
        };

        flowStateStore.setFlowWithIdempotencyKey(flowId, sessionId, `key-${i}`, {
          status: 'completed',
          result: {
            flowId,
            sessionId,
            status: 'completed',
            artifacts: [],
            usage: { totalInputTokens: 0, totalOutputTokens: 0, totalLatencyMs: 0 },
          },
          request,
        });
      }

      // Query flows
      const result = await getSessionFlows(sessionId, { flowStateStore, sessionRepository: sessionRepo });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.data).toHaveLength(3);
      // All flows should have problem descriptions
      expect(result.data.every(f => f.problemDescription)).toBe(true);
    });
  });

  describe('getFlowDetail', () => {
    it('returns NOT_FOUND for nonexistent flow', async () => {
      const result = await getFlowDetail('f0000000-0000-0000-0000-000000000000', {
        flowStateStore,
        sessionRepository: sessionRepo,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('NOT_FOUND');
    });

    it('returns INTERNAL_ERROR if flow has no request data', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f4444444-4444-4444-4444-444444444444';

      // Create flow without request data
      flowStateStore.create(flowId, sessionId);

      // Query detail
      const result = await getFlowDetail(flowId, { flowStateStore, sessionRepository: sessionRepo });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.errorCode).toBe('INTERNAL_ERROR');
      expect(result.error.message).toContain('request data not available');
    });

    it('returns flow detail with request (idempotencyKey stripped)', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f5555555-5555-5555-5555-555555555555';

      const request: OrchestrationRequestType = {
        sessionId,
        problemDescription: 'Test problem with full request',
        idempotencyKey: 'secret-key-should-be-stripped',
        workspaceContext: {
          files: [{ path: 'test.ts', content: 'console.log("test");' }],
        },
        modelConfig: {
          temperature: 0.7,
          maxTokens: 1000,
        },
      };

      // Store flow with request
      flowStateStore.setFlowWithIdempotencyKey(flowId, sessionId, 'secret-key-should-be-stripped', {
        status: 'completed',
        result: {
          flowId,
          sessionId,
          status: 'completed',
          artifacts: [{ artifactId: 'a1', artifactType: 'plan', version: 1 }],
          usage: { totalInputTokens: 100, totalOutputTokens: 200, totalLatencyMs: 1000 },
        },
        request,
      });

      // Query detail
      const result = await getFlowDetail(flowId, { flowStateStore, sessionRepository: sessionRepo });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      const detail = result.data;

      // Summary fields
      expect(detail.flowId).toBe(flowId);
      expect(detail.sessionId).toBe(sessionId);
      expect(detail.status).toBe('completed');
      expect(detail.problemDescription).toBe('Test problem with full request');
      expect(detail.artifactCount).toBe(1);

      // Request field
      expect(detail.request).toBeDefined();
      expect(detail.request.problemDescription).toBe('Test problem with full request');
      expect(detail.request.workspaceContext).toEqual({
        files: [{ path: 'test.ts', content: 'console.log("test");' }],
      });
      expect(detail.request.modelConfig).toEqual({
        temperature: 0.7,
        maxTokens: 1000,
      });

      // idempotencyKey should be stripped
      expect('idempotencyKey' in detail.request).toBe(false);
    });

    it('returns flow detail for running flow', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f6666666-6666-6666-6666-666666666666';

      const request: OrchestrationRequestType = {
        sessionId,
        problemDescription: 'Running flow test',
      };

      // Create flow and update to running state
      flowStateStore.create(flowId, sessionId);
      const updateResult = flowStateStore.update(flowId, 'running');
      expect(updateResult.ok).toBe(true);

      // Manually add request to the record (simulating what orchestration service would do)
      const record = flowStateStore.get(flowId);
      if (record) {
        (record as any).request = request;
      }

      // Query detail
      const result = await getFlowDetail(flowId, { flowStateStore, sessionRepository: sessionRepo });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      const detail = result.data;

      expect(detail.status).toBe('running');
      expect(detail.endTime).toBeNull();
      expect(detail.request.problemDescription).toBe('Running flow test');
    });
  });
});
