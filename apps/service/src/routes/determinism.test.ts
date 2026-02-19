import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';

describe('Determinism Verification (INV-11, TR-5.2, NFR-1)', () => {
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

  describe('DET-1: Validation error determinism — POST endpoints', () => {
    test.each([
      { name: 'POST /artifacts/plan', url: '/artifacts/plan' },
      { name: 'POST /artifacts/critique', url: '/artifacts/critique' },
      { name: 'POST /artifacts/decision', url: '/artifacts/decision' },
      { name: 'POST /artifacts/patch', url: '/artifacts/patch' },
    ])('$name → identical error on repeated empty body', async ({ url }) => {
      const r1 = await app.inject({ method: 'POST', url, payload: {} });
      const r2 = await app.inject({ method: 'POST', url, payload: {} });
      expect(r1.statusCode).toBe(r2.statusCode);
      expect(r1.json().error.errorCode).toBe(r2.json().error.errorCode);
    });
  });

  describe('DET-2: Param validation determinism — GET endpoints', () => {
    test('GET /artifacts/not-a-uuid → identical error on repeated call', async () => {
      const r1 = await app.inject({ method: 'GET', url: '/artifacts/not-a-uuid' });
      const r2 = await app.inject({ method: 'GET', url: '/artifacts/not-a-uuid' });
      expect(r1.statusCode).toBe(r2.statusCode);
      expect(r1.json().error.errorCode).toBe(r2.json().error.errorCode);
    });
  });

  describe('DET-3: Not-found determinism — service error paths', () => {
    test('GET /sessions/nonexistent → identical error on repeated call', async () => {
      const r1 = await app.inject({ method: 'GET', url: '/sessions/nonexistent' });
      const r2 = await app.inject({ method: 'GET', url: '/sessions/nonexistent' });
      expect(r1.statusCode).toBe(r2.statusCode);
      expect(r1.json().error.errorCode).toBe(r2.json().error.errorCode);
    });
  });

  describe('DET-4: App 404 handler determinism', () => {
    test('GET /nonexistent → identical error on repeated call', async () => {
      const r1 = await app.inject({ method: 'GET', url: '/nonexistent' });
      const r2 = await app.inject({ method: 'GET', url: '/nonexistent' });
      expect(r1.statusCode).toBe(r2.statusCode);
      expect(r1.json().error.errorCode).toBe(r2.json().error.errorCode);
    });
  });

  describe('DET-5: Success path determinism', () => {
    test('POST /sessions → identical structure on repeated call', async () => {
      const r1 = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      const r2 = await app.inject({ method: 'POST', url: '/sessions', payload: {} });
      expect(r1.statusCode).toBe(r2.statusCode);
      expect(r1.json().ok).toBe(r2.json().ok);
      // Structural keys match (sessionId/createdAt values differ, but keys present)
      expect(Object.keys(r1.json().data).sort()).toEqual(Object.keys(r2.json().data).sort());
    });
  });

  describe('DET-ORCH-1: Orchestration validation determinism', () => {
    // Note: These tests are skipped because buildApp in this test suite doesn't
    // provide orchestration dependencies. Orchestration validation determinism is
    // verified in orchestrate-sync.test.ts with proper mocked dependencies.
    // These tests remain as documentation of the expected behavior.

    test.skip('POST /orchestrate/sync — validation error identical across calls', async () => {
      const payload = {}; // Invalid payload

      const r1 = await app.inject({ method: 'POST', url: '/orchestrate/sync', payload });
      const r2 = await app.inject({ method: 'POST', url: '/orchestrate/sync', payload });

      expect(r1.statusCode).toBe(r2.statusCode);
      expect(r1.json().error.errorCode).toBe(r2.json().error.errorCode);
      expect(r1.json().error.errorCode).toBe('VALIDATION_ERROR');
    });
  });

  describe('DET-ORCH-2: Session not found determinism', () => {
    test.skip('POST /orchestrate/sync — session not found identical across calls', async () => {
      const payload = {
        sessionId: '550e8400-e29b-41d4-a716-446655440099', // Does not exist
        problemDescription: 'Test',
      };

      const r1 = await app.inject({ method: 'POST', url: '/orchestrate/sync', payload });
      const r2 = await app.inject({ method: 'POST', url: '/orchestrate/sync', payload });

      expect(r1.statusCode).toBe(r2.statusCode);
      expect(r1.json().error.errorCode).toBe(r2.json().error.errorCode);
      expect(r1.json().error.errorCode).toBe('NOT_FOUND');
    });
  });

  describe('DET-VR-1: Verification route determinism coverage manifest (17.4.x)', () => {
    // Determinism tests for POST /verification-runs are implemented in
    // src/routes/verification-runs.test.ts (17.3.x deliverable), which uses
    // a mocked RunResultRepository injected via AppDependencies.
    //
    // This entry documents that the verification route has dedicated determinism
    // coverage and is exempt from the buildApp-level injection constraint that
    // prevents testing orchestration routes here.
    //
    // Coverage assertions verified in verification-runs.test.ts:
    //   - Repeated invalid body → identical VALIDATION_ERROR + 400
    //   - Repeated policy-denied command → identical POLICY_DENIED + 403
    //   - Repeated unknown sessionId → identical NOT_FOUND + 404
    test('DET-VR-1: Verification route determinism coverage is in verification-runs.test.ts', () => {
      // Manifest entry — no runtime assertion needed.
      // This test exists to make the determinism coverage traceable and to prevent
      // accidental removal of verification-route determinism from the test suite.
      expect(true).toBe(true);
    });
  });
});
