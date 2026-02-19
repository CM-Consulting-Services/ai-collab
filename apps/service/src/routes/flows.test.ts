// WBS 13.4.x: Flow routes tests

import { describe, it, expect, beforeEach } from 'vitest';
import { buildApp } from '../app.js';
import type { FastifyInstance } from 'fastify';
import { InMemorySessionRepository } from '../repository/in-memory-session-repository.js';
import { InMemoryArtifactRepository } from '../repository/in-memory-artifact-repository.js';
import { FlowStateStore } from '../orchestration/flow-state-store.js';
import { createSession } from '../service/session-service.js';
import type { OrchestrationRequestType } from '@ai-collab/protocol';

describe('Flow Routes', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;
  let flowStateStore: FlowStateStore;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    artifactRepo = new InMemoryArtifactRepository();
    flowStateStore = new FlowStateStore();

    // Build app with orchestration deps (needed for flow routes)
    app = await buildApp({
      sessionRepo,
      artifactRepo,
      orchestration: {
        sessionRepository: sessionRepo,
        flowStateStore,
        sessionFlowLock: {} as any,
        executeFlow: async () => ({ ok: true, data: {} as any }),
        stepRunner: {} as any,
      },
    });
  });

  describe('GET /sessions/:sessionId/flows', () => {
    it('returns 200 with empty array for session with no flows', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;

      // Request flows
      const response = await app.inject({
        method: 'GET',
        url: `/sessions/${sessionId}/flows`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.ok).toBe(true);
      expect(body.data).toEqual([]);
    });

    it('returns 404 for nonexistent session', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/sessions/00000000-0000-0000-0000-000000000000/flows',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.ok).toBe(false);
      expect(body.error.errorCode).toBe('NOT_FOUND');
    });

    it('returns 200 with flow summaries', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f1111111-1111-1111-1111-111111111111';

      const request: OrchestrationRequestType = {
        sessionId,
        problemDescription: 'API test problem',
        idempotencyKey: 'api-test-key',
      };

      // Store flow
      flowStateStore.setFlowWithIdempotencyKey(flowId, sessionId, 'api-test-key', {
        status: 'completed',
        result: {
          flowId,
          sessionId,
          status: 'completed',
          artifacts: [
            { artifactId: 'a1', artifactType: 'plan', version: 1 },
            { artifactId: 'a2', artifactType: 'decision', version: 1 },
          ],
          usage: { totalInputTokens: 100, totalOutputTokens: 200, totalLatencyMs: 1000 },
        },
        request,
      });

      // Request flows
      const response = await app.inject({
        method: 'GET',
        url: `/sessions/${sessionId}/flows`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.ok).toBe(true);
      expect(body.data).toHaveLength(1);

      const summary = body.data[0];
      expect(summary.flowId).toBe(flowId);
      expect(summary.sessionId).toBe(sessionId);
      expect(summary.status).toBe('completed');
      expect(summary.startTime).toBeDefined();
      expect(summary.endTime).toBeDefined();
      expect(summary.problemDescription).toBe('API test problem');
      expect(summary.artifactCount).toBe(2);
    });

    it('returns OkEnvelope shape', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;

      // Request flows
      const response = await app.inject({
        method: 'GET',
        url: `/sessions/${sessionId}/flows`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      // Verify OkEnvelope shape
      expect(body).toHaveProperty('ok', true);
      expect(body).toHaveProperty('data');
      expect(Array.isArray(body.data)).toBe(true);
    });
  });

  describe('GET /flows/:flowId', () => {
    it('returns 404 for nonexistent flow', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/flows/f0000000-0000-0000-0000-000000000000',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.ok).toBe(false);
      expect(body.error.errorCode).toBe('NOT_FOUND');
    });

    it('returns 500 if flow has no request data', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f2222222-2222-2222-2222-222222222222';

      // Create flow without request data
      flowStateStore.create(flowId, sessionId);

      // Request detail
      const response = await app.inject({
        method: 'GET',
        url: `/flows/${flowId}`,
      });

      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.ok).toBe(false);
      expect(body.error.errorCode).toBe('INTERNAL_ERROR');
    });

    it('returns 200 with flow detail including request', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f3333333-3333-3333-3333-333333333333';

      const request: OrchestrationRequestType = {
        sessionId,
        problemDescription: 'Detail API test',
        idempotencyKey: 'secret-key',
        workspaceContext: {
          files: [{ path: 'test.ts', content: 'test' }],
        },
      };

      // Store flow
      flowStateStore.setFlowWithIdempotencyKey(flowId, sessionId, 'secret-key', {
        status: 'completed',
        result: {
          flowId,
          sessionId,
          status: 'completed',
          artifacts: [{ artifactId: 'a1', artifactType: 'patch', version: 1 }],
          usage: { totalInputTokens: 50, totalOutputTokens: 100, totalLatencyMs: 500 },
        },
        request,
      });

      // Request detail
      const response = await app.inject({
        method: 'GET',
        url: `/flows/${flowId}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.ok).toBe(true);

      const detail = body.data;
      expect(detail.flowId).toBe(flowId);
      expect(detail.sessionId).toBe(sessionId);
      expect(detail.status).toBe('completed');
      expect(detail.problemDescription).toBe('Detail API test');
      expect(detail.artifactCount).toBe(1);

      // Verify request included
      expect(detail.request).toBeDefined();
      expect(detail.request.problemDescription).toBe('Detail API test');
      expect(detail.request.workspaceContext).toEqual({
        files: [{ path: 'test.ts', content: 'test' }],
      });

      // Verify idempotencyKey stripped
      expect(detail.request.idempotencyKey).toBeUndefined();
    });

    it('returns OkEnvelope shape', async () => {
      // Create session
      const sessionResult = await createSession(sessionRepo, { metadata: {} });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const sessionId = sessionResult.data.sessionId;
      const flowId = 'f4444444-4444-4444-4444-444444444444';

      const request: OrchestrationRequestType = {
        sessionId,
        problemDescription: 'Envelope test',
      };

      flowStateStore.setFlowWithIdempotencyKey(flowId, sessionId, 'test-key', {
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

      // Request detail
      const response = await app.inject({
        method: 'GET',
        url: `/flows/${flowId}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      // Verify OkEnvelope shape
      expect(body).toHaveProperty('ok', true);
      expect(body).toHaveProperty('data');
      expect(typeof body.data).toBe('object');
      expect(body.data).toHaveProperty('flowId');
      expect(body.data).toHaveProperty('sessionId');
      expect(body.data).toHaveProperty('status');
      expect(body.data).toHaveProperty('request');
    });
  });
});
