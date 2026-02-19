import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';

describe('Security Boundary Enforcement (SR-5.1, INV-12)', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    artifactRepo = new InMemoryArtifactRepository();
    app = await buildApp({ sessionRepo, artifactRepo });
  });

  afterEach(async () => {
    await app.close();
  });

  describe('SB-1: POST endpoints reject invalid body before service call', () => {
    test.each([
      { name: 'POST /artifacts/plan — empty body', url: '/artifacts/plan' },
      { name: 'POST /artifacts/critique — empty body', url: '/artifacts/critique' },
      { name: 'POST /artifacts/decision — empty body', url: '/artifacts/decision' },
      { name: 'POST /artifacts/patch — empty body', url: '/artifacts/patch' },
    ])('$name → no artifactRepo.create call', async ({ url }) => {
      const createSpy = vi.spyOn(artifactRepo, 'create');
      const response = await app.inject({ method: 'POST', url, payload: {} });
      expect(response.statusCode).toBe(400);
      expect(createSpy).not.toHaveBeenCalled();
    });

    test('POST /sessions — strict rejection → no sessionRepo.create call', async () => {
      const createSpy = vi.spyOn(sessionRepo, 'create');
      const response = await app.inject({
        method: 'POST',
        url: '/sessions',
        payload: { unknown: true },
      });
      expect(response.statusCode).toBe(400);
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('SB-2: GET endpoints reject invalid params before service call', () => {
    test('GET /artifacts/:id — invalid UUID → no repo call', async () => {
      const findSpy = vi.spyOn(artifactRepo, 'findById');
      const response = await app.inject({ method: 'GET', url: '/artifacts/not-a-uuid' });
      expect(response.statusCode).toBe(400);
      expect(findSpy).not.toHaveBeenCalled();
    });

    test('GET /artifacts/:id/versions/:v — invalid UUID → no repo call', async () => {
      const findSpy = vi.spyOn(artifactRepo, 'findById');
      const response = await app.inject({
        method: 'GET',
        url: '/artifacts/not-a-uuid/versions/1',
      });
      expect(response.statusCode).toBe(400);
      expect(findSpy).not.toHaveBeenCalled();
    });
  });

  describe('SB-ORCH-1: Orchestration validation before service call', () => {
    // Note: These tests are skipped because buildApp in this test suite doesn't
    // provide orchestration dependencies. Orchestration validation is tested in
    // orchestrate-sync.test.ts with proper mocked dependencies.
    // These tests remain as documentation of the expected behavior.

    test.skip('POST /orchestrate/sync — invalid payload → no service call', async () => {
      // Spy on sessionRepository to detect if orchestration service is called
      const findSpy = vi.spyOn(sessionRepo, 'findById');

      const response = await app.inject({
        method: 'POST',
        url: '/orchestrate/sync',
        payload: {}, // Invalid - missing required fields
      });

      expect(response.statusCode).toBe(400);
      expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
      // If validation passed, service would call sessionRepo.findById
      expect(findSpy).not.toHaveBeenCalled();
    });

    test.skip('POST /orchestrate/sync — invalid sessionId → no service call', async () => {
      const findSpy = vi.spyOn(sessionRepo, 'findById');

      const response = await app.inject({
        method: 'POST',
        url: '/orchestrate/sync',
        payload: {
          sessionId: 'not-a-uuid',
          problemDescription: 'Test problem',
        },
      });

      expect(response.statusCode).toBe(400);
      expect(findSpy).not.toHaveBeenCalled();
    });

    test.skip('POST /orchestrate/sync — missing problemDescription → no service call', async () => {
      const findSpy = vi.spyOn(sessionRepo, 'findById');

      const response = await app.inject({
        method: 'POST',
        url: '/orchestrate/sync',
        payload: {
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
        },
      });

      expect(response.statusCode).toBe(400);
      expect(findSpy).not.toHaveBeenCalled();
    });
  });
});
