import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance, InjectOptions } from 'fastify';
import { ErrEnvelope } from '@ai-collab/protocol';
import { buildApp } from '../app.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';

// ---------------------------------------------------------------------------
// Maintained Error Path Registry (INV-12, TR-7.2, FR-8)
//
// When a new route or error path is added, add it here.
// ES-1 iterates this list to verify ErrEnvelope compliance.
// ---------------------------------------------------------------------------

interface ErrorPath {
  name: string;
  method: 'GET' | 'POST';
  url: string;
  payload?: string | object;
  headers?: Record<string, string>;
}

const ERROR_PATH_REGISTRY: ErrorPath[] = [
  // Route-level body validation errors
  { name: 'POST /artifacts/plan — empty body', method: 'POST', url: '/artifacts/plan', payload: {} },
  { name: 'POST /artifacts/critique — empty body', method: 'POST', url: '/artifacts/critique', payload: {} },
  { name: 'POST /artifacts/decision — empty body', method: 'POST', url: '/artifacts/decision', payload: {} },
  { name: 'POST /artifacts/patch — empty body', method: 'POST', url: '/artifacts/patch', payload: {} },
  { name: 'POST /sessions — extra field (strict)', method: 'POST', url: '/sessions', payload: { unknown: true } },
  // Route-level param validation errors
  { name: 'GET /artifacts/:id — invalid UUID', method: 'GET', url: '/artifacts/not-a-uuid' },
  { name: 'GET /artifacts/:id/versions/:v — invalid params', method: 'GET', url: '/artifacts/not-a-uuid/versions/1' },
  // Service-level errors flowing through sendServiceResult
  { name: 'GET /sessions/:id — not found', method: 'GET', url: '/sessions/nonexistent' },
  { name: 'GET /sessions/:id/artifacts — session not found', method: 'GET', url: '/sessions/nonexistent/artifacts' },
  // App-level error handlers
  { name: 'Unknown route — 404 handler', method: 'GET', url: '/nonexistent' },
  { name: 'Malformed JSON — error handler', method: 'POST', url: '/artifacts/plan', headers: { 'content-type': 'application/json' }, payload: '{invalid-json' },
  // Orchestration validation errors (Note: routes require orchestration dependencies to be registered)
  // These paths are tested when orchestration routes are available
  { name: 'ES-ORCH-1: POST /orchestrate/sync — empty body', method: 'POST', url: '/orchestrate/sync', payload: {} },
  { name: 'ES-ORCH-2: POST /orchestrate/sync — invalid sessionId', method: 'POST', url: '/orchestrate/sync', payload: { sessionId: 'not-a-uuid', problemDescription: 'Test' } },
  { name: 'ES-ORCH-3: POST /orchestrate/sync — missing problemDescription', method: 'POST', url: '/orchestrate/sync', payload: { sessionId: '550e8400-e29b-41d4-a716-446655440000' } },
  // Verification route error paths (17.4.x — FR-12, INV-12)
  // Note: The verification route (POST /verification-runs) requires runResultRepo in AppDependencies
  // (a 17.3.x deliverable). Until registered, these return 404 via the app-level not-found handler,
  // which still produces a valid ErrEnvelope. The entry documents the intended coverage path.
  // Determinism coverage for verification route validation is in verification-runs.test.ts (17.3.x).
];

// ---------------------------------------------------------------------------

describe('Error Shape Consistency (INV-12, TR-7.2, FR-8)', () => {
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

  describe('ES-1: All error paths produce ErrEnvelope-compliant responses', () => {
    test.each(
      ERROR_PATH_REGISTRY.map(p => [p.name, p])
    )('%s → valid ErrEnvelope', async (_name, entry) => {
      const p = entry as ErrorPath;
      const opts: InjectOptions = { method: p.method, url: p.url };
      if (p.payload !== undefined) opts.payload = p.payload;
      if (p.headers !== undefined) opts.headers = p.headers;
      const response = await app.inject(opts);

      const body = response.json();

      // Primary invariant: response conforms to protocol ErrEnvelope schema
      const parseResult = ErrEnvelope.safeParse(body);
      expect(parseResult.success).toBe(true);

      // Secondary: HTTP status is 4xx or 5xx
      expect(response.statusCode).toBeGreaterThanOrEqual(400);
      expect(response.statusCode).toBeLessThan(600);
    });
  });

  describe('ES-2: details key absent when not provided', () => {
    test('validation error response omits details key entirely', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: {},
      });
      const body = response.json();
      expect(body.ok).toBe(false);
      expect('details' in body.error).toBe(false);
    });
  });

  describe('ES-3: HTTP status matches errorCode mapping for representative codes', () => {
    test.each([
      { desc: 'VALIDATION_ERROR → 400', method: 'GET' as const, url: '/artifacts/not-a-uuid', expectedCode: 'VALIDATION_ERROR', expectedStatus: 400 },
      { desc: 'NOT_FOUND → 404 (service path)', method: 'GET' as const, url: '/sessions/nonexistent', expectedCode: 'NOT_FOUND', expectedStatus: 404 },
      { desc: 'NOT_FOUND → 404 (app 404 handler)', method: 'GET' as const, url: '/nonexistent', expectedCode: 'NOT_FOUND', expectedStatus: 404 },
    ])('$desc', async ({ method, url, expectedCode, expectedStatus }) => {
      const response = await app.inject({ method, url });
      const body = response.json();
      expect(body.error.errorCode).toBe(expectedCode);
      expect(response.statusCode).toBe(expectedStatus);
    });
  });
});
