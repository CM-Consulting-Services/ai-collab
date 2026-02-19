import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function validPlanPayload(sessionId: string): Record<string, unknown> {
  return {
    sessionId,
    artifactId: '550e8400-e29b-41d4-a716-446655440000',
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    problemSummary: 'Contract compliance test',
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: { test: 'T', expectedIfTrue: 'Y', expectedIfFalse: 'N' },
    }],
  };
}

function validCritiquePayload(sessionId: string, targetId: string): Record<string, unknown> {
  return {
    sessionId,
    artifactId: '550e8400-e29b-41d4-a716-446655440001',
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    target: { artifactId: targetId, version: 1 },
    summary: 'Contract test critique',
    findings: [{ id: 'f1', category: 'gap', statement: 'Test finding' }],
  };
}

function validDecisionPayload(sessionId: string, consideredId: string): Record<string, unknown> {
  return {
    sessionId,
    artifactId: '550e8400-e29b-41d4-a716-446655440002',
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    decision: 'Proceed',
    rationale: 'Evidence supports',
    considered: [{ artifactId: consideredId, version: 1 }],
  };
}

function validPatchPayload(sessionId: string, appliesToId: string): Record<string, unknown> {
  return {
    sessionId,
    artifactId: '550e8400-e29b-41d4-a716-446655440004',
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    appliesTo: { artifactId: appliesToId, version: 1 },
    summary: 'Contract test patch',
    targetFiles: [{
      path: 'src/index.ts',
      hunks: [{
        oldRange: { start: 1, count: 1 },
        newRange: { start: 1, count: 1 },
        oldContent: 'old',
        newContent: 'new',
      }],
    }],
  };
}

// ---------------------------------------------------------------------------

describe('API Contract Compliance (TR-5.1, INV-10)', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp({
      sessionRepo: new InMemorySessionRepository(),
      artifactRepo: new InMemoryArtifactRepository(),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // AC-1: Health endpoint
  describe('AC-1: GET /health', () => {
    test('returns 200 with status indicator', async () => {
      const r = await app.inject({ method: 'GET', url: '/health' });
      expect(r.statusCode).toBe(200);
      // Note: health returns {status: 'ok'}, not OkEnvelope — known deviation (UF-1)
      expect(r.json().status).toBe('ok');
    });
  });

  // AC-2: Create Session
  describe('AC-2: POST /sessions', () => {
    test('returns 201 with OkEnvelope containing session', async () => {
      const r = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      expect(r.statusCode).toBe(201);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(body.data.sessionId).toBeDefined();
      expect(body.data.state).toBe('open');
      expect(body.data.createdAt).toBeDefined();
    });
  });

  // AC-3: Get Session
  describe('AC-3: GET /sessions/:sessionId', () => {
    test('returns 200 with OkEnvelope containing session', async () => {
      const create = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const sessionId = create.json().data.sessionId;

      const r = await app.inject({ method: 'GET', url: `/sessions/${sessionId}` });
      expect(r.statusCode).toBe(200);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(body.data.sessionId).toBe(sessionId);
    });

    test('returns 404 NOT_FOUND for missing session', async () => {
      const r = await app.inject({ method: 'GET', url: '/sessions/nonexistent' });
      expect(r.statusCode).toBe(404);
      expect(r.json().error.errorCode).toBe('NOT_FOUND');
    });
  });

  // AC-4: List Session Artifacts
  describe('AC-4: GET /sessions/:sessionId/artifacts', () => {
    test('returns 200 with OkEnvelope containing artifact array', async () => {
      const create = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const sessionId = create.json().data.sessionId;

      const r = await app.inject({ method: 'GET', url: `/sessions/${sessionId}/artifacts` });
      expect(r.statusCode).toBe(200);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(Array.isArray(body.data)).toBe(true);
    });

    // Note: query params (type filter, latest-only) not implemented (UF-2)
  });

  // AC-5: Create artifact endpoints — 201 with OkEnvelope
  describe('AC-5: POST /artifacts/* — create endpoints return 201', () => {
    test('POST /artifacts/plan → 201 OkEnvelope with plan artifact', async () => {
      const create = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const sessionId = create.json().data.sessionId;

      const r = await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(sessionId),
      });
      expect(r.statusCode).toBe(201);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(body.data.artifactType).toBe('plan');
      expect(body.data.createdAt).toBeDefined();
    });

    test('POST /artifacts/critique → 201 OkEnvelope with critique artifact', async () => {
      const create = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const sessionId = create.json().data.sessionId;
      const planId = '550e8400-e29b-41d4-a716-446655440000';
      await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(sessionId),
      });

      const r = await app.inject({
        method: 'POST',
        url: '/artifacts/critique',
        payload: validCritiquePayload(sessionId, planId),
      });
      expect(r.statusCode).toBe(201);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(body.data.artifactType).toBe('critique');
    });

    test('POST /artifacts/decision → 201 OkEnvelope with decision artifact', async () => {
      const create = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const sessionId = create.json().data.sessionId;
      const planId = '550e8400-e29b-41d4-a716-446655440000';
      await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(sessionId),
      });

      const r = await app.inject({
        method: 'POST',
        url: '/artifacts/decision',
        payload: validDecisionPayload(sessionId, planId),
      });
      expect(r.statusCode).toBe(201);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(body.data.artifactType).toBe('decision');
    });
  });

  // AC-6: Retrieve artifact endpoints — 200 with OkEnvelope
  describe('AC-6: GET /artifacts/* — retrieval endpoints return 200', () => {
    test('GET /artifacts/:id → 200 OkEnvelope with latest version', async () => {
      const create = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const sessionId = create.json().data.sessionId;
      const planId = '550e8400-e29b-41d4-a716-446655440000';
      await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(sessionId),
      });

      const r = await app.inject({ method: 'GET', url: `/artifacts/${planId}` });
      expect(r.statusCode).toBe(200);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(body.data.artifactId).toBe(planId);
    });

    test('GET /artifacts/:id/versions/:v → 200 OkEnvelope with specific version', async () => {
      const create = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const sessionId = create.json().data.sessionId;
      const planId = '550e8400-e29b-41d4-a716-446655440000';
      await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(sessionId),
      });

      const r = await app.inject({ method: 'GET', url: `/artifacts/${planId}/versions/1` });
      expect(r.statusCode).toBe(200);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(body.data.version).toBe(1);
    });
  });

  // AC-7: Create Patch artifact endpoint
  describe('AC-7: POST /artifacts/patch — creates patch artifact', () => {
    test('POST /artifacts/patch → 201 OkEnvelope with patch artifact', async () => {
      const create = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const sessionId = create.json().data.sessionId;
      const planId = '550e8400-e29b-41d4-a716-446655440000';
      // Create a plan for the decision to reference
      await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(sessionId),
      });
      // Create a decision for the patch to reference via appliesTo
      const decisionResp = await app.inject({
        method: 'POST',
        url: '/artifacts/decision',
        payload: validDecisionPayload(sessionId, planId),
      });
      const decisionId = decisionResp.json().data.artifactId;

      const r = await app.inject({
        method: 'POST',
        url: '/artifacts/patch',
        payload: validPatchPayload(sessionId, decisionId),
      });
      expect(r.statusCode).toBe(201);
      const body = r.json();
      expect(body.ok).toBe(true);
      expect(body.data.artifactType).toBe('patch');
      expect(body.data.createdAt).toBeDefined();
    });
  });
});
