import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Writable } from 'node:stream';
import { buildApp } from '../app.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';

const FIXED_SESSION_ID = 'test-session-id';

function validPlanPayload(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    sessionId: FIXED_SESSION_ID,
    artifactId: '550e8400-e29b-41d4-a716-446655440000',
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    problemSummary: 'Service timeout under load',
    hypotheses: [{
      id: 'h1',
      statement: 'Connection pool exhaustion causes timeouts',
      falsification: {
        test: 'Monitor pool usage under load',
        expectedIfTrue: 'Pool at 100% before timeouts',
        expectedIfFalse: 'Pool has capacity during timeouts',
      },
    }],
    ...overrides,
  };
}

async function createOpenSession(app: FastifyInstance, sessionId: string = FIXED_SESSION_ID): Promise<string> {
  // Create session via API
  const response = await app.inject({
    method: 'POST',
    url: '/sessions',
    payload: {},
  });
  return response.json().data.sessionId;
}

describe('POST /artifacts/plan', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    app = await buildApp({
      sessionRepo,
      artifactRepo: new InMemoryArtifactRepository(),
    });
    // Create an open session with a known ID
    const { createSession } = await import('../service/index.js');
    await createSession(sessionRepo, {
      uuid: () => FIXED_SESSION_ID,
      now: () => '2026-02-02T12:00:00.000Z',
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // EP-T1: valid plan → 201 OkEnvelope
  test('valid plan returns 201 with OkEnvelope', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toBeDefined();
    expect(body.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  // EP-T2: response has artifactType: 'plan' and createdAt
  test('response has server-set artifactType and createdAt', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });
    const body = response.json();
    expect(body.data.artifactType).toBe('plan');
    expect(body.data.createdAt).toBeTruthy();
    expect(typeof body.data.createdAt).toBe('string');
  });

  // EP-T3: unknown field → 400 VALIDATION_ERROR
  test('unknown field rejected with 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({ extraField: true }),
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-T4: missing problemSummary → 400 VALIDATION_ERROR
  test('missing problemSummary returns 400 VALIDATION_ERROR', async () => {
    const { problemSummary, ...payload } = validPlanPayload();
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload,
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-T5: empty hypotheses → 400 VALIDATION_ERROR
  test('empty hypotheses returns 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({ hypotheses: [] }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-T6: non-existent session → 404 NOT_FOUND
  test('non-existent session returns 404 NOT_FOUND', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({ sessionId: 'nonexistent-session' }),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.errorCode).toBe('NOT_FOUND');
  });

  // EP-T7: closed session → 409 SESSION_CLOSED
  test('closed session returns 409 SESSION_CLOSED', async () => {
    // Close the session
    await sessionRepo.save({
      sessionId: FIXED_SESSION_ID,
      state: 'closed',
      createdAt: '2026-02-02T12:00:00.000Z',
      closedAt: '2026-02-02T13:00:00.000Z',
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('SESSION_CLOSED');
  });

  // EP-T8: duplicate (artifactId, version) → 409 VERSION_CONFLICT
  test('duplicate (artifactId, version) returns 409 VERSION_CONFLICT', async () => {
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('VERSION_CONFLICT');
  });

  // EP-T9: pinned status mapping at integration level
  describe('pinned error status mapping', () => {
    test('exercises all four error paths with correct (statusCode, errorCode) pairs', async () => {
      // 400 VALIDATION_ERROR — missing required field
      const validationResp = await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload({ hypotheses: [] }),
      });
      expect(validationResp.statusCode).toBe(400);
      expect(validationResp.json().error.errorCode).toBe('VALIDATION_ERROR');

      // 404 NOT_FOUND — nonexistent session
      const notFoundResp = await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload({ sessionId: 'no-such-session' }),
      });
      expect(notFoundResp.statusCode).toBe(404);
      expect(notFoundResp.json().error.errorCode).toBe('NOT_FOUND');

      // 409 SESSION_CLOSED — closed session
      await sessionRepo.save({
        sessionId: FIXED_SESSION_ID,
        state: 'closed',
        createdAt: '2026-02-02T12:00:00.000Z',
        closedAt: '2026-02-02T13:00:00.000Z',
      });
      const closedResp = await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(),
      });
      expect(closedResp.statusCode).toBe(409);
      expect(closedResp.json().error.errorCode).toBe('SESSION_CLOSED');

      // Reopen for VERSION_CONFLICT test
      await sessionRepo.save({
        sessionId: FIXED_SESSION_ID,
        state: 'open',
        createdAt: '2026-02-02T12:00:00.000Z',
      });

      // 409 VERSION_CONFLICT — duplicate identity
      await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(),
      });
      const conflictResp = await app.inject({
        method: 'POST',
        url: '/artifacts/plan',
        payload: validPlanPayload(),
      });
      expect(conflictResp.statusCode).toBe(409);
      expect(conflictResp.json().error.errorCode).toBe('VERSION_CONFLICT');
    });
  });

  // EP-VP1: VERSION_CONFLICT returns HTTP 409 for plan
  test('EP-VP1: VERSION_CONFLICT returns HTTP 409 for plan (duplicate version)', async () => {
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });
    expect(response.statusCode).toBe(409);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // EP-T10: all errors use ErrEnvelope shape
  test('all errors use ErrEnvelope shape', async () => {
    // Generate a validation error
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({ hypotheses: [] }),
    });
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBeDefined();
    expect(typeof body.error.errorCode).toBe('string');
    expect(typeof body.error.message).toBe('string');

    // Generate a NOT_FOUND error
    const notFoundResp = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({ sessionId: 'no-session' }),
    });
    const notFoundBody = notFoundResp.json();
    expect(notFoundBody.ok).toBe(false);
    expect(typeof notFoundBody.error.errorCode).toBe('string');
    expect(typeof notFoundBody.error.message).toBe('string');
  });

  // EP-T11: malformed JSON → 400 VALIDATION_ERROR in ErrEnvelope
  test('malformed JSON returns 400 VALIDATION_ERROR in ErrEnvelope', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      headers: { 'content-type': 'application/json' },
      payload: '{invalid json',
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-T12: closed session + would-fail-validation body → 409 SESSION_CLOSED
  test('closed session with body that would fail schema validation returns 409 SESSION_CLOSED', async () => {
    // Close the session
    await sessionRepo.save({
      sessionId: FIXED_SESSION_ID,
      state: 'closed',
      createdAt: '2026-02-02T12:00:00.000Z',
      closedAt: '2026-02-02T13:00:00.000Z',
    });

    // version: 2 with no supersedesVersion passes DTO (no superRefine)
    // but would fail PlanArtifact.safeParse() at service level
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({ version: 2 }),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('SESSION_CLOSED');
  });

  // EP-T13: client-supplied createdAt and artifactType → 400 VALIDATION_ERROR
  test('client-supplied createdAt and artifactType rejected with 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({
        createdAt: '2026-01-01T00:00:00.000Z',
        artifactType: 'plan',
      }),
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });
});

const TARGET_PLAN_ID = '660e8400-e29b-41d4-a716-446655440000';
const CRITIQUE_ID = '550e8400-e29b-41d4-a716-446655440001';

function validCritiquePayload(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    sessionId: FIXED_SESSION_ID,
    artifactId: CRITIQUE_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    target: { artifactId: TARGET_PLAN_ID, version: 1 },
    summary: 'The plan has gaps in error handling',
    findings: [{
      id: 'f1',
      category: 'gap',
      statement: 'No retry logic for transient failures',
    }],
    ...overrides,
  };
}

describe('POST /artifacts/critique', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    app = await buildApp({
      sessionRepo,
      artifactRepo: new InMemoryArtifactRepository(),
    });
    // Create an open session with a known ID
    const { createSession } = await import('../service/index.js');
    await createSession(sessionRepo, {
      uuid: () => FIXED_SESSION_ID,
      now: () => '2026-02-02T12:00:00.000Z',
    });
    // Create a target plan for critique to reference
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: {
        sessionId: FIXED_SESSION_ID,
        artifactId: TARGET_PLAN_ID,
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        problemSummary: 'Target problem',
        hypotheses: [{
          id: 'h1',
          statement: 'Test hypothesis',
          falsification: {
            test: 'Test check',
            expectedIfTrue: 'True result',
            expectedIfFalse: 'False result',
          },
        }],
      },
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // EP-C1: valid critique → 201 OkEnvelope
  test('valid critique returns 201 with OkEnvelope', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload(),
    });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toBeDefined();
    expect(body.data.artifactId).toBe(CRITIQUE_ID);
    expect(body.data.target).toEqual({ artifactId: TARGET_PLAN_ID, version: 1 });
  });

  // EP-C2: response has server-set fields
  test('response has server-set artifactType and createdAt', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload(),
    });
    const body = response.json();
    expect(body.data.artifactType).toBe('critique');
    expect(body.data.createdAt).toBeTruthy();
    expect(typeof body.data.createdAt).toBe('string');
  });

  // EP-C3: unknown field → 400 VALIDATION_ERROR
  test('unknown field rejected with 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload({ extraField: true }),
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-C4: missing summary → 400 VALIDATION_ERROR
  test('missing summary returns 400 VALIDATION_ERROR', async () => {
    const { summary, ...payload } = validCritiquePayload();
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload,
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-C5: empty findings → 400 VALIDATION_ERROR
  test('empty findings returns 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload({ findings: [] }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-C6: non-existent target artifactId → 400 REFERENCE_INVALID
  test('non-existent target artifactId returns 400 REFERENCE_INVALID', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload({
        target: { artifactId: '770e8400-e29b-41d4-a716-446655440000', version: 1 },
      }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('REFERENCE_INVALID');
  });

  // EP-C7: non-existent session → 404 NOT_FOUND
  test('non-existent session returns 404 NOT_FOUND', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload({ sessionId: 'nonexistent-session' }),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.errorCode).toBe('NOT_FOUND');
  });

  // EP-C8: closed session → 409 SESSION_CLOSED
  test('closed session returns 409 SESSION_CLOSED', async () => {
    await sessionRepo.save({
      sessionId: FIXED_SESSION_ID,
      state: 'closed',
      createdAt: '2026-02-02T12:00:00.000Z',
      closedAt: '2026-02-02T13:00:00.000Z',
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('SESSION_CLOSED');
  });

  // EP-C9: duplicate (artifactId, version) → 409 VERSION_CONFLICT
  test('duplicate (artifactId, version) returns 409 VERSION_CONFLICT', async () => {
    await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('VERSION_CONFLICT');
  });

  // EP-C10: all errors use ErrEnvelope shape
  test('all errors use ErrEnvelope shape', async () => {
    // DTO validation error
    const validationResp = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload({ findings: [] }),
    });
    const validationBody = validationResp.json();
    expect(validationBody.ok).toBe(false);
    expect(typeof validationBody.error.errorCode).toBe('string');
    expect(typeof validationBody.error.message).toBe('string');

    // Service-level error (NOT_FOUND)
    const notFoundResp = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload({ sessionId: 'no-session' }),
    });
    const notFoundBody = notFoundResp.json();
    expect(notFoundBody.ok).toBe(false);
    expect(typeof notFoundBody.error.errorCode).toBe('string');
    expect(typeof notFoundBody.error.message).toBe('string');
  });

  // EP-C11: client-supplied createdAt and artifactType → 400 VALIDATION_ERROR
  test('client-supplied createdAt and artifactType rejected with 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload({
        createdAt: '2026-01-01T00:00:00.000Z',
        artifactType: 'critique',
      }),
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-VC1: VERSION_CONFLICT returns HTTP 409 for critique (missing prior version)
  test('EP-VC1: VERSION_CONFLICT returns HTTP 409 for critique (missing prior version)', async () => {
    // Try to create v2 without v1 existing
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/critique',
      payload: validCritiquePayload({
        version: 2,
        supersedesVersion: 1,
      }),
    });
    expect(response.statusCode).toBe(409);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VERSION_CONFLICT');
  });
});

const DECISION_ID = '550e8400-e29b-41d4-a716-446655440002';

function validDecisionPayload(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    sessionId: FIXED_SESSION_ID,
    artifactId: DECISION_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    decision: 'Proceed with hypothesis h1',
    rationale: 'Evidence supports the connection pool theory',
    considered: [{ artifactId: TARGET_PLAN_ID, version: 1 }],
    ...overrides,
  };
}

describe('POST /artifacts/decision', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    app = await buildApp({
      sessionRepo,
      artifactRepo: new InMemoryArtifactRepository(),
    });
    const { createSession } = await import('../service/index.js');
    await createSession(sessionRepo, {
      uuid: () => FIXED_SESSION_ID,
      now: () => '2026-02-02T12:00:00.000Z',
    });
    // Create a target plan for decision to reference
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: {
        sessionId: FIXED_SESSION_ID,
        artifactId: TARGET_PLAN_ID,
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        problemSummary: 'Target problem',
        hypotheses: [{
          id: 'h1',
          statement: 'Test hypothesis',
          falsification: {
            test: 'Test check',
            expectedIfTrue: 'True result',
            expectedIfFalse: 'False result',
          },
        }],
      },
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // EP-D1: valid decision → 201 OkEnvelope
  test('valid decision returns 201 with OkEnvelope', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload(),
    });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toBeDefined();
    expect(body.data.artifactId).toBe(DECISION_ID);
    expect(body.data.considered).toEqual([{ artifactId: TARGET_PLAN_ID, version: 1 }]);
  });

  // EP-D2: response has server-set fields
  test('response has server-set artifactType and createdAt', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload(),
    });
    const body = response.json();
    expect(body.data.artifactType).toBe('decision');
    expect(body.data.createdAt).toBeTruthy();
    expect(typeof body.data.createdAt).toBe('string');
  });

  // EP-D3: unknown field → 400 VALIDATION_ERROR
  test('unknown field rejected with 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({ extraField: true }),
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-D4: missing decision field → 400 VALIDATION_ERROR
  test('missing decision field returns 400 VALIDATION_ERROR', async () => {
    const { decision, ...payload } = validDecisionPayload();
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload,
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-D5: empty considered array → 400 VALIDATION_ERROR
  test('empty considered returns 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({ considered: [] }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-D6: non-existent considered artifactId → 400 REFERENCE_INVALID
  test('non-existent considered artifactId returns 400 REFERENCE_INVALID', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({
        considered: [{ artifactId: '880e8400-e29b-41d4-a716-446655440000', version: 1 }],
      }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('REFERENCE_INVALID');
  });

  // EP-D7: non-existent session → 404 NOT_FOUND
  test('non-existent session returns 404 NOT_FOUND', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({ sessionId: 'nonexistent-session' }),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.errorCode).toBe('NOT_FOUND');
  });

  // EP-D8: closed session → 409 SESSION_CLOSED
  test('closed session returns 409 SESSION_CLOSED', async () => {
    await sessionRepo.save({
      sessionId: FIXED_SESSION_ID,
      state: 'closed',
      createdAt: '2026-02-02T12:00:00.000Z',
      closedAt: '2026-02-02T13:00:00.000Z',
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('SESSION_CLOSED');
  });

  // EP-D9: duplicate (artifactId, version) → 409 VERSION_CONFLICT
  test('duplicate (artifactId, version) returns 409 VERSION_CONFLICT', async () => {
    await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('VERSION_CONFLICT');
  });

  // EP-D10: error responses use ErrEnvelope and non-201 status
  test('error responses use ErrEnvelope shape and non-201 status', async () => {
    // DTO validation error (400)
    const validationResp = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({ considered: [] }),
    });
    const validationBody = validationResp.json();
    expect(validationBody.ok).toBe(false);
    expect(typeof validationBody.error.errorCode).toBe('string');
    expect(typeof validationBody.error.message).toBe('string');
    expect(validationResp.statusCode).not.toBe(201);

    // Service-level error (NOT_FOUND → 404)
    const notFoundResp = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({ sessionId: 'no-session' }),
    });
    const notFoundBody = notFoundResp.json();
    expect(notFoundBody.ok).toBe(false);
    expect(typeof notFoundBody.error.errorCode).toBe('string');
    expect(typeof notFoundBody.error.message).toBe('string');
    expect(notFoundResp.statusCode).not.toBe(201);
  });

  // EP-D11: client-supplied createdAt and artifactType → 400 VALIDATION_ERROR
  test('client-supplied createdAt and artifactType rejected with 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({
        createdAt: '2026-01-01T00:00:00.000Z',
        artifactType: 'decision',
      }),
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-D12: closesSession=true closes session via API
  test('closesSession=true closes session via API', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({ closesSession: true }),
    });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.closesSession).toBe(true);

    // Verify session is now closed via GET
    const sessionResp = await app.inject({
      method: 'GET',
      url: `/sessions/${FIXED_SESSION_ID}`,
    });
    const sessionBody = sessionResp.json();
    expect(sessionBody.ok).toBe(true);
    expect(sessionBody.data.state).toBe('closed');
    expect(sessionBody.data.closedAt).toBeTruthy();
    expect(typeof sessionBody.data.closedAt).toBe('string');
  });

  // EP-VD1: VERSION_CONFLICT returns HTTP 409 for decision (branching supersession)
  test('EP-VD1: VERSION_CONFLICT returns HTTP 409 for decision (branching supersession)', async () => {
    // Create v1
    await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload(),
    });

    // Create v2 superseding v1
    await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({
        artifactId: DECISION_ID, // same artifactId
        version: 2,
        supersedesVersion: 1,
      }),
    });

    // Try to create v3 that also supersedes v1 (branching)
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: validDecisionPayload({
        artifactId: DECISION_ID,
        version: 3,
        supersedesVersion: 1,
      }),
    });
    expect(response.statusCode).toBe(409);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VERSION_CONFLICT');
  });
});

describe('GET /artifacts/:artifactId', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    app = await buildApp({
      sessionRepo,
      artifactRepo: new InMemoryArtifactRepository(),
    });
    const { createSession } = await import('../service/index.js');
    await createSession(sessionRepo, {
      uuid: () => FIXED_SESSION_ID,
      now: () => '2026-02-02T12:00:00.000Z',
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // EP-R1: GET /artifacts/:artifactId returns latest version
  test('EP-R1: returns latest version when artifact exists', async () => {
    // Create v1
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });
    // Create v2
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({ version: 2, supersedesVersion: 1 }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/artifacts/550e8400-e29b-41d4-a716-446655440000',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.version).toBe(2);
    expect(body.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  // EP-R2: GET /artifacts/:artifactId returns 404 for unknown artifactId
  test('EP-R2: returns 404 NOT_FOUND for unknown artifactId', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/artifacts/00000000-0000-0000-0000-000000000000',
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  // EP-R3: GET /artifacts/:artifactId returns 400 for invalid UUID format
  test('EP-R3: returns 400 VALIDATION_ERROR for invalid UUID format', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/artifacts/not-a-uuid',
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });
});

describe('GET /artifacts/:artifactId/versions/:version', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    app = await buildApp({
      sessionRepo,
      artifactRepo: new InMemoryArtifactRepository(),
    });
    const { createSession } = await import('../service/index.js');
    await createSession(sessionRepo, {
      uuid: () => FIXED_SESSION_ID,
      now: () => '2026-02-02T12:00:00.000Z',
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // EP-R4: GET /artifacts/:artifactId/versions/:version returns specific version
  test('EP-R4: returns specific version when it exists', async () => {
    // Create v1
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });
    // Create v2
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload({ version: 2, supersedesVersion: 1 }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/artifacts/550e8400-e29b-41d4-a716-446655440000/versions/1',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.version).toBe(1);
    expect(body.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  // EP-R5: GET /artifacts/:artifactId/versions/:version returns 404 for unknown artifactId
  test('EP-R5: returns 404 NOT_FOUND for unknown artifactId', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/artifacts/00000000-0000-0000-0000-000000000000/versions/1',
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  // EP-R6: GET /artifacts/:artifactId/versions/:version returns 404 for unknown version
  test('EP-R6: returns 404 NOT_FOUND for unknown version', async () => {
    // Create v1
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: validPlanPayload(),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/artifacts/550e8400-e29b-41d4-a716-446655440000/versions/2',
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  // EP-R7: GET /artifacts/:artifactId/versions/:version returns 400 for invalid version format
  test('EP-R7: returns 400 VALIDATION_ERROR for invalid version format', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/artifacts/550e8400-e29b-41d4-a716-446655440000/versions/abc',
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });
});

// ---------------------------------------------------------------------------
// POST /artifacts/patch — EP-PA tests (6.3.1)
// ---------------------------------------------------------------------------

const PATCH_TARGET_DECISION_ID = '770e8400-e29b-41d4-a716-446655440000';
const PATCH_ID = '550e8400-e29b-41d4-a716-446655440003';

function validPatchPayload(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    sessionId: FIXED_SESSION_ID,
    artifactId: PATCH_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    appliesTo: { artifactId: PATCH_TARGET_DECISION_ID, version: 1 },
    summary: 'Fix timeout handling in connection pool',
    targetFiles: [{
      path: 'src/pool.ts',
      hunks: [{
        oldRange: { start: 1, count: 1 },
        newRange: { start: 1, count: 1 },
        oldContent: 'const timeout = 5000;',
        newContent: 'const timeout = 30000;',
      }],
    }],
    ...overrides,
  };
}

describe('POST /artifacts/patch', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    app = await buildApp({
      sessionRepo,
      artifactRepo: new InMemoryArtifactRepository(),
    });
    // Create an open session with a known ID
    const { createSession } = await import('../service/index.js');
    await createSession(sessionRepo, {
      uuid: () => FIXED_SESSION_ID,
      now: () => '2026-02-02T12:00:00.000Z',
    });
    // Create a target plan for the decision
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: {
        sessionId: FIXED_SESSION_ID,
        artifactId: TARGET_PLAN_ID,
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        problemSummary: 'Target problem for patch tests',
        hypotheses: [{
          id: 'h1',
          statement: 'Test hypothesis',
          falsification: {
            test: 'Test check',
            expectedIfTrue: 'True result',
            expectedIfFalse: 'False result',
          },
        }],
      },
    });
    // Create a target decision for the patch appliesTo reference
    await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: {
        sessionId: FIXED_SESSION_ID,
        artifactId: PATCH_TARGET_DECISION_ID,
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        decision: 'Proceed with fix',
        rationale: 'Timeout too low',
        considered: [{ artifactId: TARGET_PLAN_ID, version: 1 }],
      },
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // EP-PA-1: valid patch → 201 OkEnvelope
  test('EP-PA-1: valid patch returns 201 with OkEnvelope', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload(),
    });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toBeDefined();
    expect(body.data.artifactId).toBe(PATCH_ID);
  });

  // EP-PA-2: response has server-set artifactType and createdAt
  test('EP-PA-2: response has server-set artifactType and createdAt', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload(),
    });
    const body = response.json();
    expect(body.data.artifactType).toBe('patch');
    expect(body.data.createdAt).toBeTruthy();
    expect(typeof body.data.createdAt).toBe('string');
  });

  // EP-PA-3: unknown field → 400 VALIDATION_ERROR
  test('EP-PA-3: unknown field rejected with 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({ extraField: true }),
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-PA-4: empty targetFiles → 400 VALIDATION_ERROR
  test('EP-PA-4: empty targetFiles returns 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({ targetFiles: [] }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-PA-5: empty hunks in a file → 400 VALIDATION_ERROR
  test('EP-PA-5: empty hunks returns 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({
        targetFiles: [{ path: 'src/pool.ts', hunks: [] }],
      }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-PA-6: missing summary → 400 VALIDATION_ERROR
  test('EP-PA-6: missing summary returns 400 VALIDATION_ERROR', async () => {
    const { summary, ...payload } = validPatchPayload();
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload,
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-PA-7: non-existent appliesTo → 400 REFERENCE_INVALID
  test('EP-PA-7: non-existent appliesTo returns 400 REFERENCE_INVALID', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({
        appliesTo: { artifactId: '880e8400-e29b-41d4-a716-446655440000', version: 1 },
      }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('REFERENCE_INVALID');
  });

  // EP-PA-8: non-existent session → 404 NOT_FOUND
  test('EP-PA-8: non-existent session returns 404 NOT_FOUND', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({ sessionId: 'nonexistent-session' }),
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.errorCode).toBe('NOT_FOUND');
  });

  // EP-PA-9: closed session → 409 SESSION_CLOSED
  test('EP-PA-9: closed session returns 409 SESSION_CLOSED', async () => {
    await sessionRepo.save({
      sessionId: FIXED_SESSION_ID,
      state: 'closed',
      createdAt: '2026-02-02T12:00:00.000Z',
      closedAt: '2026-02-02T13:00:00.000Z',
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('SESSION_CLOSED');
  });

  // EP-PA-10: duplicate (artifactId, version) → 409 VERSION_CONFLICT
  test('EP-PA-10: duplicate (artifactId, version) returns 409 VERSION_CONFLICT', async () => {
    await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('VERSION_CONFLICT');
  });

  // EP-PA-11: all errors use ErrEnvelope shape
  test('EP-PA-11: all errors use ErrEnvelope shape', async () => {
    // DTO validation error
    const validationResp = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({ targetFiles: [] }),
    });
    const validationBody = validationResp.json();
    expect(validationBody.ok).toBe(false);
    expect(typeof validationBody.error.errorCode).toBe('string');
    expect(typeof validationBody.error.message).toBe('string');

    // Service-level error (NOT_FOUND)
    const notFoundResp = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({ sessionId: 'no-session' }),
    });
    const notFoundBody = notFoundResp.json();
    expect(notFoundBody.ok).toBe(false);
    expect(typeof notFoundBody.error.errorCode).toBe('string');
    expect(typeof notFoundBody.error.message).toBe('string');
  });

  // EP-PA-12: client-supplied createdAt and artifactType → 400 VALIDATION_ERROR
  test('EP-PA-12: client-supplied createdAt and artifactType rejected with 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({
        createdAt: '2026-01-01T00:00:00.000Z',
        artifactType: 'patch',
      }),
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-PA-13: VERSION_CONFLICT returns 409 (missing prior version)
  test('EP-PA-13: VERSION_CONFLICT returns HTTP 409 for patch (missing prior version)', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({
        version: 2,
        supersedesVersion: 1,
      }),
    });
    expect(response.statusCode).toBe(409);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VERSION_CONFLICT');
  });

  // EP-PA-14: pinned status mapping exercises all error paths
  describe('pinned error status mapping', () => {
    test('exercises all error paths with correct (statusCode, errorCode) pairs', async () => {
      // 400 VALIDATION_ERROR — empty targetFiles
      const validationResp = await app.inject({
        method: 'POST',
        url: '/artifacts/patch',
        payload: validPatchPayload({ targetFiles: [] }),
      });
      expect(validationResp.statusCode).toBe(400);
      expect(validationResp.json().error.errorCode).toBe('VALIDATION_ERROR');

      // 404 NOT_FOUND — nonexistent session
      const notFoundResp = await app.inject({
        method: 'POST',
        url: '/artifacts/patch',
        payload: validPatchPayload({ sessionId: 'no-such-session' }),
      });
      expect(notFoundResp.statusCode).toBe(404);
      expect(notFoundResp.json().error.errorCode).toBe('NOT_FOUND');

      // 409 SESSION_CLOSED — closed session
      await sessionRepo.save({
        sessionId: FIXED_SESSION_ID,
        state: 'closed',
        createdAt: '2026-02-02T12:00:00.000Z',
        closedAt: '2026-02-02T13:00:00.000Z',
      });
      const closedResp = await app.inject({
        method: 'POST',
        url: '/artifacts/patch',
        payload: validPatchPayload(),
      });
      expect(closedResp.statusCode).toBe(409);
      expect(closedResp.json().error.errorCode).toBe('SESSION_CLOSED');

      // Reopen for VERSION_CONFLICT test
      await sessionRepo.save({
        sessionId: FIXED_SESSION_ID,
        state: 'open',
        createdAt: '2026-02-02T12:00:00.000Z',
      });

      // 409 VERSION_CONFLICT — duplicate identity
      await app.inject({
        method: 'POST',
        url: '/artifacts/patch',
        payload: validPatchPayload(),
      });
      const conflictResp = await app.inject({
        method: 'POST',
        url: '/artifacts/patch',
        payload: validPatchPayload(),
      });
      expect(conflictResp.statusCode).toBe(409);
      expect(conflictResp.json().error.errorCode).toBe('VERSION_CONFLICT');
    });
  });
});

// ---------------------------------------------------------------------------
// PATCH /artifacts/decision — EP-DU tests (19.1.x)
// ---------------------------------------------------------------------------

const DU_DECISION_ID = '550e8400-e29b-41d4-a716-446655440004';
const DU_PLAN_ID = '660e8400-e29b-41d4-a716-446655440004';

function validDecisionUpdatePayload(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    targetArtifactId: DU_DECISION_ID,
    targetVersion: 2,
    ...overrides,
  };
}

describe('PATCH /artifacts/decision', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    app = await buildApp({
      sessionRepo,
      artifactRepo: new InMemoryArtifactRepository(),
    });
    const { createSession } = await import('../service/index.js');
    await createSession(sessionRepo, {
      uuid: () => FIXED_SESSION_ID,
      now: () => '2026-02-02T12:00:00.000Z',
    });
    // Create a plan
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: {
        sessionId: FIXED_SESSION_ID,
        artifactId: DU_PLAN_ID,
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        problemSummary: 'Decision update test plan',
        hypotheses: [{
          id: 'h1',
          statement: 'Test hypothesis',
          falsification: {
            test: 'Test check',
            expectedIfTrue: 'True result',
            expectedIfFalse: 'False result',
          },
        }],
      },
    });
    // Create v1 of the decision (required as prior version)
    await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: {
        sessionId: FIXED_SESSION_ID,
        artifactId: DU_DECISION_ID,
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        decision: 'Proceed with plan',
        rationale: 'Evidence supports it',
        considered: [{ artifactId: DU_PLAN_ID, version: 1 }],
      },
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // EP-DU-1: valid update → 200 OkEnvelope with new version
  test('EP-DU-1: valid update returns 200 with new decision version', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: validDecisionUpdatePayload(),
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.artifactId).toBe(DU_DECISION_ID);
    expect(body.data.version).toBe(2);
    expect(body.data.supersedesVersion).toBe(1);
  });

  // EP-DU-2: invalid payload (missing targetArtifactId) → 400 VALIDATION_ERROR
  test('EP-DU-2: missing targetArtifactId returns 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: { targetVersion: 2 },
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-DU-3: invalid UUID for targetArtifactId → 400 VALIDATION_ERROR
  test('EP-DU-3: invalid UUID returns 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: validDecisionUpdatePayload({ targetArtifactId: 'not-a-uuid' }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-DU-4: targetVersion = 0 → 400 VALIDATION_ERROR
  test('EP-DU-4: targetVersion = 0 returns 400 VALIDATION_ERROR', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: validDecisionUpdatePayload({ targetVersion: 0 }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.errorCode).toBe('VALIDATION_ERROR');
  });

  // EP-DU-5: targetVersion = 1 → 409 VERSION_CONFLICT (no prior to supersede)
  test('EP-DU-5: targetVersion = 1 returns 409 VERSION_CONFLICT', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: validDecisionUpdatePayload({ targetVersion: 1 }),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('VERSION_CONFLICT');
  });

  // EP-DU-6: non-existent artifact → 404 NOT_FOUND
  test('EP-DU-6: non-existent artifact returns 404 NOT_FOUND', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: { targetArtifactId: 'aabbccdd-1234-4abc-8def-aabbccdd0001', targetVersion: 2 },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.errorCode).toBe('NOT_FOUND');
  });

  // EP-DU-7: duplicate version → 409 VERSION_CONFLICT
  test('EP-DU-7: duplicate targetVersion returns 409 VERSION_CONFLICT', async () => {
    // Create v2 first
    await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: validDecisionUpdatePayload(),
    });
    // Try again → VERSION_CONFLICT
    const response = await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: validDecisionUpdatePayload(),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.errorCode).toBe('VERSION_CONFLICT');
  });

  // EP-DU-8: all error responses use ErrEnvelope shape
  test('EP-DU-8: error responses use ErrEnvelope shape', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/artifacts/decision',
      payload: { targetVersion: 2 }, // missing targetArtifactId
    });
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(typeof body.error.errorCode).toBe('string');
    expect(typeof body.error.message).toBe('string');
  });
});

// ---------------------------------------------------------------------------
// Patch Logging Integration (6.3.7)
// ---------------------------------------------------------------------------

describe('Patch Logging Integration (6.3.7)', () => {
  let app: FastifyInstance;
  let sessionRepo: InMemorySessionRepository;
  let logLines: string[];

  beforeEach(async () => {
    logLines = [];
    const logStream = new Writable({
      write(chunk, _encoding, callback) {
        logLines.push(chunk.toString());
        callback();
      },
    });

    sessionRepo = new InMemorySessionRepository();
    const artifactRepo = new InMemoryArtifactRepository();
    app = await buildApp({
      sessionRepo,
      artifactRepo,
      logger: { level: 'info', stream: logStream },
    });

    // Setup: create session
    const { createSession } = await import('../service/index.js');
    await createSession(sessionRepo, {
      uuid: () => FIXED_SESSION_ID,
      now: () => '2026-02-02T12:00:00.000Z',
    });
    // Create a target plan for the decision
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: {
        sessionId: FIXED_SESSION_ID,
        artifactId: TARGET_PLAN_ID,
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        problemSummary: 'Target problem for logging tests',
        hypotheses: [{
          id: 'h1',
          statement: 'Test hypothesis',
          falsification: {
            test: 'Test check',
            expectedIfTrue: 'True result',
            expectedIfFalse: 'False result',
          },
        }],
      },
    });
    // Create a target decision for the patch appliesTo reference
    await app.inject({
      method: 'POST',
      url: '/artifacts/decision',
      payload: {
        sessionId: FIXED_SESSION_ID,
        artifactId: PATCH_TARGET_DECISION_ID,
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        decision: 'Proceed with fix',
        rationale: 'Timeout too low',
        considered: [{ artifactId: TARGET_PLAN_ID, version: 1 }],
      },
    });
  });

  afterEach(async () => {
    await app.close();
  });

  test('LOG-PA-1: successful patch creation logs artifact.create.success with structured fields', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload(),
    });
    expect(response.statusCode).toBe(201);

    const parsed = logLines
      .filter(line => line.trim().length > 0)
      .map(line => {
        try { return JSON.parse(line); } catch { return null; }
      })
      .filter(Boolean);
    const successLog = parsed.find(
      (entry: Record<string, unknown>) => entry.event === 'artifact.create.success' && entry.artifactType === 'patch'
    );
    expect(successLog).toBeDefined();
    expect(successLog.sessionId).toBe(FIXED_SESSION_ID);
    expect(successLog.artifactId).toBeDefined();
    expect(successLog.artifactType).toBe('patch');
  });

  test('LOG-PA-2: failed patch creation logs artifact.create.failed with errorCode', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/artifacts/patch',
      payload: validPatchPayload({ sessionId: 'nonexistent-session' }),
    });
    expect(response.statusCode).toBe(404);

    const parsed = logLines
      .filter(line => line.trim().length > 0)
      .map(line => {
        try { return JSON.parse(line); } catch { return null; }
      })
      .filter(Boolean);
    const failLog = parsed.find(
      (entry: Record<string, unknown>) => entry.event === 'artifact.create.failed' && entry.artifactType === 'patch'
    );
    expect(failLog).toBeDefined();
    expect(failLog.errorCode).toBe('NOT_FOUND');
  });
});
