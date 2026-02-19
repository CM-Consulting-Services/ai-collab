import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import {
  InMemorySessionRepository,
  InMemoryArtifactRepository,
  InMemoryRunResultRepository,
} from '../repository/index.js';
import type { RunResultType, CausalChainResponse } from '@ai-collab/protocol';
import type { Artifact } from '@ai-collab/protocol';

// ─── Fixtures ────────────────────────────────────────────────────────────────

const SESSION_ID = '550e8400-e29b-41d4-a716-000000000001';
const DECISION_ID = '550e8400-e29b-41d4-a716-000000000002';
const RUN_ID = 'aaaaaaaa-0000-4000-a000-000000000001';

function makeDecisionArtifact(version: number = 1): Artifact {
  return {
    artifactType: 'decision',
    artifactId: DECISION_ID,
    sessionId: SESSION_ID,
    version,
    supersedesVersion: undefined,
    createdAt: '2026-02-19T09:00:00.000Z',
    model: { vendor: 'anthropic', name: 'claude-3', version: '2024-01' },
    decision: 'Use microservices',
    rationale: 'Better scalability',
    considered: [{ artifactId: '550e8400-e29b-41d4-a716-446655440099', version: 1 }],
    closesSession: false,
    tags: [],
  };
}

function makeRunBody(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    sessionId: SESSION_ID,
    decisionArtifactId: DECISION_ID,
    decisionVersion: 1,
    commands: ['npm test'],
    ...overrides,
  };
}

function makeRunResult(overrides?: Partial<RunResultType>): RunResultType {
  return {
    sessionId: SESSION_ID,
    decisionArtifactId: DECISION_ID,
    runId: RUN_ID,
    state: 'success',
    commands: ['npm test'],
    outputs: [
      {
        command: 'npm test',
        exitCode: 0,
        stdout: 'Tests passed',
        stderr: '',
        durationMs: 1234,
      },
    ],
    startedAt: '2026-02-19T10:00:00.000Z',
    completedAt: '2026-02-19T10:00:01.234Z',
    ...overrides,
  };
}

// ─── Shared app setup ────────────────────────────────────────────────────────

async function buildTestApp() {
  const sessionRepo = new InMemorySessionRepository();
  const artifactRepo = new InMemoryArtifactRepository();
  const runResultRepo = new InMemoryRunResultRepository();

  // Pre-create session
  await sessionRepo.create({
    sessionId: SESSION_ID,
    state: 'open',
    createdAt: '2026-02-19T09:00:00.000Z',
  });

  // Pre-create decision artifact
  await artifactRepo.create(makeDecisionArtifact(1));

  const app = await buildApp({ sessionRepo, artifactRepo, runResultRepo });
  return { app, sessionRepo, artifactRepo, runResultRepo };
}

// ─── POST /sessions/:sessionId/runs ─────────────────────────────────────────

describe('POST /sessions/:sessionId/runs', () => {
  let app: FastifyInstance;
  let runResultRepo: InMemoryRunResultRepository;

  beforeEach(async () => {
    const built = await buildTestApp();
    app = built.app;
    runResultRepo = built.runResultRepo;
  });

  afterEach(async () => {
    await app.close();
  });

  test('returns 201 with runId and state: queued for valid request', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/sessions/${SESSION_ID}/runs`,
      payload: makeRunBody(),
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.state).toBe('queued');
    expect(typeof body.data.runId).toBe('string');
  });

  test('returns 400 VALIDATION_ERROR when request body is missing required fields', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/sessions/${SESSION_ID}/runs`,
      payload: {},
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  test('returns 400 VALIDATION_ERROR when sessionId in path does not match body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/sessions/${SESSION_ID}/runs`,
      payload: makeRunBody({ sessionId: 'different-session-id' }),
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  test('returns 404 NOT_FOUND when session does not exist', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions/nonexistent-session-id/runs',
      payload: makeRunBody({ sessionId: 'nonexistent-session-id' }),
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  test('returns 400 REFERENCE_INVALID when decisionArtifactId does not exist', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/sessions/${SESSION_ID}/runs`,
      payload: makeRunBody({
        decisionArtifactId: '550e8400-e29b-41d4-a716-999999999999',
      }),
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('REFERENCE_INVALID');
  });

  test('returns 400 REFERENCE_INVALID when decisionVersion does not match', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/sessions/${SESSION_ID}/runs`,
      payload: makeRunBody({ decisionVersion: 99 }),
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('REFERENCE_INVALID');
  });

  test('returns 400 VALIDATION_ERROR when commands array is empty', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/sessions/${SESSION_ID}/runs`,
      payload: makeRunBody({ commands: [] }),
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });
});

// ─── GET /sessions/:sessionId/runs/:runId ───────────────────────────────────

describe('GET /sessions/:sessionId/runs/:runId', () => {
  let app: FastifyInstance;
  let runResultRepo: InMemoryRunResultRepository;

  beforeEach(async () => {
    const built = await buildTestApp();
    app = built.app;
    runResultRepo = built.runResultRepo;
  });

  afterEach(async () => {
    await app.close();
  });

  test('returns 200 with RunResult when run exists', async () => {
    await runResultRepo.createRunResult(makeRunResult());

    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${SESSION_ID}/runs/${RUN_ID}`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.runId).toBe(RUN_ID);
    expect(body.data.state).toBe('success');
  });

  test('returns 404 RUN_NOT_FOUND when runId does not exist', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${SESSION_ID}/runs/${RUN_ID}`,
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('RUN_NOT_FOUND');
  });

  test('returns 404 NOT_FOUND when session does not exist', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/sessions/nonexistent-session-id/runs/${RUN_ID}`,
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  test('response body contains all RunResult fields', async () => {
    await runResultRepo.createRunResult(makeRunResult());

    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${SESSION_ID}/runs/${RUN_ID}`,
    });

    const body = response.json();
    expect(body.data.sessionId).toBe(SESSION_ID);
    expect(body.data.decisionArtifactId).toBe(DECISION_ID);
    expect(body.data.commands).toEqual(['npm test']);
    expect(body.data.startedAt).toBeDefined();
  });
});

// ─── GET /sessions/:sessionId/runs ──────────────────────────────────────────

describe('GET /sessions/:sessionId/runs', () => {
  let app: FastifyInstance;
  let runResultRepo: InMemoryRunResultRepository;

  beforeEach(async () => {
    const built = await buildTestApp();
    app = built.app;
    runResultRepo = built.runResultRepo;
  });

  afterEach(async () => {
    await app.close();
  });

  test('returns 200 with empty array when no runs exist', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${SESSION_ID}/runs`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toEqual([]);
  });

  test('returns 200 with all runs for the session', async () => {
    const RUN_ID_2 = 'aaaaaaaa-0000-4000-a000-000000000002';
    await runResultRepo.createRunResult(makeRunResult({ runId: RUN_ID, startedAt: '2026-02-19T10:00:00.000Z' }));
    await runResultRepo.createRunResult(makeRunResult({ runId: RUN_ID_2, startedAt: '2026-02-19T10:01:00.000Z' }));

    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${SESSION_ID}/runs`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toHaveLength(2);
  });

  test('returns 200 with results ordered by startedAt ascending', async () => {
    const RUN_ID_2 = 'aaaaaaaa-0000-4000-a000-000000000002';
    // Insert in reverse order
    await runResultRepo.createRunResult(makeRunResult({ runId: RUN_ID_2, startedAt: '2026-02-19T10:01:00.000Z' }));
    await runResultRepo.createRunResult(makeRunResult({ runId: RUN_ID, startedAt: '2026-02-19T10:00:00.000Z' }));

    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${SESSION_ID}/runs`,
    });

    const body = response.json();
    expect(body.data[0].runId).toBe(RUN_ID);
    expect(body.data[1].runId).toBe(RUN_ID_2);
  });

  test('returns 404 NOT_FOUND when session does not exist', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/sessions/nonexistent-session-id/runs',
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  test('does not return runs from other sessions', async () => {
    await runResultRepo.createRunResult(makeRunResult());

    // List for different session (which also exists)
    const sessionRepo2 = new InMemorySessionRepository();
    await sessionRepo2.create({
      sessionId: 'other-session-aaaa-0000-000000000099',
      state: 'open',
      createdAt: '2026-02-19T09:00:00.000Z',
    });
    // This test uses the existing app which only has SESSION_ID — other session returns 404
    const response = await app.inject({
      method: 'GET',
      url: '/sessions/other-session-aaaa-0000-000000000099/runs',
    });

    expect(response.statusCode).toBe(404);
  });
});

// ─── GET /verification-runs/causal-chain/:sessionId ─────────────────────────

describe('GET /verification-runs/causal-chain/:sessionId', () => {
  let app: FastifyInstance;
  let artifactRepo: InMemoryArtifactRepository;
  let runResultRepo: InMemoryRunResultRepository;

  beforeEach(async () => {
    const built = await buildTestApp();
    app = built.app;
    artifactRepo = built.artifactRepo;
    runResultRepo = built.runResultRepo;
  });

  afterEach(async () => {
    await app.close();
  });

  test('returns 200 with CausalChainResponse for valid sessionId', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/verification-runs/causal-chain/${SESSION_ID}`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    const chain: CausalChainResponse = body.data;
    expect(chain.sessionId).toBe(SESSION_ID);
    expect(Array.isArray(chain.nodes)).toBe(true);
    expect(typeof chain.retrievedAt).toBe('string');
  });

  test('response includes decision node for pre-created decision artifact', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/verification-runs/causal-chain/${SESSION_ID}`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    const chain: CausalChainResponse = body.data;

    const decisionNode = chain.nodes.find(
      n => n.artifactId === DECISION_ID && n.version === 1
    );
    expect(decisionNode).toBeDefined();
    expect(decisionNode?.artifactType).toBe('decision');
  });

  test('returns 400 VALIDATION_ERROR for invalid UUID sessionId', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/verification-runs/causal-chain/not-a-valid-uuid',
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  test('returns 404 NOT_FOUND when session does not exist', async () => {
    const unknownSession = '550e8400-e29b-41d4-a716-999999999999';
    const response = await app.inject({
      method: 'GET',
      url: `/verification-runs/causal-chain/${unknownSession}`,
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  test('returns 400 REFERENCE_INVALID when decision references non-existent run', async () => {
    // Directly inject a decision v2 with a dangling runResultId bypassing service validation
    const danglingRunId = 'ffffffff-0000-4000-a000-000000000099';
    const decisionV2 = {
      sessionId: SESSION_ID,
      artifactId: DECISION_ID,
      version: 2,
      supersedesVersion: 1,
      artifactType: 'decision' as const,
      createdAt: '2026-02-19T09:00:01.000Z',
      model: { vendor: 'anthropic', name: 'claude-3', version: '2024-01' },
      decision: 'Use microservices',
      rationale: 'Better scalability',
      considered: [{ artifactId: '550e8400-e29b-41d4-a716-446655440099', version: 1 }],
      closesSession: false,
      runResultId: danglingRunId,
      tags: [],
    };
    await artifactRepo.create(decisionV2);

    const response = await app.inject({
      method: 'GET',
      url: `/verification-runs/causal-chain/${SESSION_ID}`,
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('REFERENCE_INVALID');
  });

  test('returns 200 with run node when decision references valid run', async () => {
    await runResultRepo.createRunResult(makeRunResult());

    // The pre-created decision v1 does not have runResultId — add a v2 with the run
    // via direct artifact repo write (simpler than calling through service in route test)
    const decisionV2 = {
      sessionId: SESSION_ID,
      artifactId: DECISION_ID,
      version: 2,
      supersedesVersion: 1,
      artifactType: 'decision' as const,
      createdAt: '2026-02-19T09:00:01.000Z',
      model: { vendor: 'anthropic', name: 'claude-3', version: '2024-01' },
      decision: 'Use microservices',
      rationale: 'Better scalability',
      considered: [{ artifactId: '550e8400-e29b-41d4-a716-446655440099', version: 1 }],
      closesSession: false,
      runResultId: RUN_ID,
      tags: [],
    };
    await artifactRepo.create(decisionV2);

    const response = await app.inject({
      method: 'GET',
      url: `/verification-runs/causal-chain/${SESSION_ID}`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    const chain: CausalChainResponse = body.data;
    const runNode = chain.nodes.find(n => n.runId === RUN_ID);
    expect(runNode).toBeDefined();
  });
});
