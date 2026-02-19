import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import {
  InMemorySessionRepository,
  InMemoryArtifactRepository,
  FileSessionRepository,
  FileArtifactRepository,
} from './index.js';
import type { SessionRepository, ArtifactRepository } from './index.js';
import { createSession } from '../service/session-service.js';
import type { CreateSessionOptions } from '../service/session-service.js';
import { createPlan } from '../service/plan-service.js';
import type { CreatePlanDeps, CreatePlanInput } from '../service/plan-service.js';
import { getSessionArtifacts } from '../service/session-service.js';
import type { GetSessionArtifactsDeps } from '../service/session-service.js';

// --- Shared test constants ---
const FIXED_SESSION_ID = 'swap-test-session';
const PLAN_ARTIFACT_ID = '00000000-0000-4000-a000-000000000001';
const FIXED_TIME = '2026-02-08T12:00:00.000Z';

const sessionOptions: CreateSessionOptions = {
  uuid: () => FIXED_SESSION_ID,
  now: () => FIXED_TIME,
};

// --- Repo factory types ---
interface RepoFactory {
  name: string;
  create: () => Promise<{ sessionRepo: SessionRepository; artifactRepo: ArtifactRepository }>;
  cleanup: () => Promise<void>;
}

function inMemoryFactory(): RepoFactory {
  return {
    name: 'InMemory',
    create: async () => ({
      sessionRepo: new InMemorySessionRepository(),
      artifactRepo: new InMemoryArtifactRepository(),
    }),
    cleanup: async () => {},
  };
}

function fileBasedFactory(): RepoFactory {
  let tmpDir: string | undefined;
  return {
    name: 'File-based',
    create: async () => {
      tmpDir = await mkdtemp(join(tmpdir(), 'repo-swap-'));
      return {
        sessionRepo: new FileSessionRepository(tmpDir),
        artifactRepo: new FileArtifactRepository(tmpDir),
      };
    },
    cleanup: async () => {
      if (tmpDir) {
        await rm(tmpDir, { recursive: true, force: true });
      }
    },
  };
}

const planInput: CreatePlanInput = {
  sessionId: FIXED_SESSION_ID,
  artifactId: PLAN_ARTIFACT_ID,
  version: 1,
  model: { vendor: 'test', name: 'test-model' },
  problemSummary: 'Swap test problem',
  hypotheses: [{
    id: 'h1',
    statement: 'Test hypothesis',
    falsification: {
      test: 'Test',
      expectedIfTrue: 'Passes',
      expectedIfFalse: 'Fails',
    },
  }],
};

// --- Service-level equivalence tests ---
describe('WBS 5.2.3: Repository Swap Verification', () => {
  const factories = [inMemoryFactory(), fileBasedFactory()];

  describe.each(factories)('$name repos — service-level parity', (factory) => {
    let sessionRepo: SessionRepository;
    let artifactRepo: ArtifactRepository;

    beforeEach(async () => {
      const repos = await factory.create();
      sessionRepo = repos.sessionRepo;
      artifactRepo = repos.artifactRepo;
    });

    afterEach(async () => {
      await factory.cleanup();
    });

    // SWAP-S1: createSession returns ok and stable fields match
    test('SWAP-S1: createSession returns ok with open session', async () => {
      const result = await createSession(sessionRepo, sessionOptions);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.sessionId).toBe(FIXED_SESSION_ID);
        expect(result.data.state).toBe('open');
        expect(result.data.createdAt).toBe(FIXED_TIME);
      }
    });

    // SWAP-S2: createPlan returns ok and artifact fields match
    test('SWAP-S2: createPlan returns ok with plan artifact', async () => {
      await createSession(sessionRepo, sessionOptions);

      const deps: CreatePlanDeps = { sessionRepo, artifactRepo };
      const result = await createPlan(deps, planInput);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.artifactId).toBe(PLAN_ARTIFACT_ID);
        expect(result.data.artifactType).toBe('plan');
        expect(result.data.version).toBe(1);
        expect(result.data.sessionId).toBe(FIXED_SESSION_ID);
      }
    });

    // SWAP-S3: getSessionArtifacts returns ordered artifacts with correct IDs
    test('SWAP-S3: getSessionArtifacts returns ordered artifacts', async () => {
      await createSession(sessionRepo, sessionOptions);

      const deps: CreatePlanDeps = { sessionRepo, artifactRepo };
      await createPlan(deps, planInput);

      const sessionArtifactsDeps: GetSessionArtifactsDeps = { sessionRepo, artifactRepo };
      const result = await getSessionArtifacts(sessionArtifactsDeps, FIXED_SESSION_ID);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(1);
        expect(result.data[0].artifactId).toBe(PLAN_ARTIFACT_ID);
        expect(result.data[0].artifactType).toBe('plan');
      }
    });
  });

  // --- Route-level equivalence tests ---
  describe.each(factories)('$name repos — route-level parity', (factory) => {
    let app: FastifyInstance;

    beforeEach(async () => {
      const repos = await factory.create();
      app = await buildApp({
        sessionRepo: repos.sessionRepo,
        artifactRepo: repos.artifactRepo,
      });
    });

    afterEach(async () => {
      await app.close();
      await factory.cleanup();
    });

    // SWAP-R1: POST /sessions returns expected envelope
    test('SWAP-R1: POST /sessions returns 201 with session envelope', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/sessions',
        payload: {},
      });
      expect(response.statusCode).toBe(201);
      const body = response.json();
      expect(body.ok).toBe(true);
      expect(body.data.state).toBe('open');
      expect(body.data).toHaveProperty('sessionId');
      expect(body.data).toHaveProperty('createdAt');
    });

    // SWAP-R2: POST /artifacts/plan returns expected envelope
    test('SWAP-R2: POST /artifacts/plan returns 201 with artifact envelope', async () => {
      // Create session first
      const sessionResp = await app.inject({
        method: 'POST',
        url: '/sessions',
        payload: {},
      });
      const sessionId = sessionResp.json().data.sessionId;

      const response = await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: {
          sessionId,
          artifactId: PLAN_ARTIFACT_ID,
          version: 1,
          model: { vendor: 'test', name: 'test-model' },
          problemSummary: 'Route swap test',
          hypotheses: [{
            id: 'h1',
            statement: 'Hypothesis',
            falsification: { test: 'T', expectedIfTrue: 'Y', expectedIfFalse: 'N' },
          }],
        },
      });
      expect(response.statusCode).toBe(201);
      const body = response.json();
      expect(body.ok).toBe(true);
      expect(body.data.artifactType).toBe('plan');
      expect(body.data.artifactId).toBe(PLAN_ARTIFACT_ID);
      expect(body.data.version).toBe(1);
    });

    // SWAP-R3: GET /sessions/:id/artifacts returns created artifact with stable fields
    test('SWAP-R3: GET /sessions/:id/artifacts returns created artifact', async () => {
      // Create session
      const sessionResp = await app.inject({
        method: 'POST',
        url: '/sessions',
        payload: {},
      });
      const sessionId = sessionResp.json().data.sessionId;

      // Create an artifact
      await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: {
          sessionId,
          artifactId: PLAN_ARTIFACT_ID,
          version: 1,
          model: { vendor: 'test', name: 'test-model' },
          problemSummary: 'Route swap test',
          hypotheses: [{
            id: 'h1',
            statement: 'Hypothesis',
            falsification: { test: 'T', expectedIfTrue: 'Y', expectedIfFalse: 'N' },
          }],
        },
      });

      // Retrieve and verify stable fields
      const response = await app.inject({
        method: 'GET',
        url: `/sessions/${sessionId}/artifacts`,
      });
      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.ok).toBe(true);
      expect(body.data).toHaveLength(1);
      expect(body.data[0].artifactType).toBe('plan');
      expect(body.data[0].artifactId).toBe(PLAN_ARTIFACT_ID);
      expect(body.data[0].version).toBe(1);
      expect(body.data[0].sessionId).toBe(sessionId);
    });

    // SWAP-R4: GET /artifacts/:id returns created artifact with stable fields
    test('SWAP-R4: GET /artifacts/:id retrieves created artifact', async () => {
      // Create session
      const sessionResp = await app.inject({
        method: 'POST',
        url: '/sessions',
        payload: {},
      });
      const sessionId = sessionResp.json().data.sessionId;

      // Create artifact
      await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: {
          sessionId,
          artifactId: PLAN_ARTIFACT_ID,
          version: 1,
          model: { vendor: 'test', name: 'test-model' },
          problemSummary: 'Route swap test',
          hypotheses: [{
            id: 'h1',
            statement: 'Hypothesis',
            falsification: { test: 'T', expectedIfTrue: 'Y', expectedIfFalse: 'N' },
          }],
        },
      });

      // Retrieve and verify stable fields
      const response = await app.inject({
        method: 'GET',
        url: `/artifacts/${PLAN_ARTIFACT_ID}`,
      });
      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.ok).toBe(true);
      expect(body.data.artifactId).toBe(PLAN_ARTIFACT_ID);
      expect(body.data.artifactType).toBe('plan');
      expect(body.data.version).toBe(1);
      expect(body.data.sessionId).toBe(sessionId);
    });

    // SWAP-R5: Missing resource paths return identical NOT_FOUND envelope and status
    test('SWAP-R5: missing resources return 404 NOT_FOUND', async () => {
      // Missing session
      const sessionResp = await app.inject({
        method: 'GET',
        url: '/sessions/nonexistent-session-id',
      });
      expect(sessionResp.statusCode).toBe(404);
      const sessionBody = sessionResp.json();
      expect(sessionBody.ok).toBe(false);
      expect(sessionBody.error.errorCode).toBe('NOT_FOUND');

      // Missing artifact
      const artifactResp = await app.inject({
        method: 'GET',
        url: `/artifacts/${PLAN_ARTIFACT_ID}`,
      });
      expect(artifactResp.statusCode).toBe(404);
      const artifactBody = artifactResp.json();
      expect(artifactBody.ok).toBe(false);
      expect(artifactBody.error.errorCode).toBe('NOT_FOUND');
    });
  });
});
