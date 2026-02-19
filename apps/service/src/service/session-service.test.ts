import { describe, it, expect, beforeEach } from 'vitest';
import { Session } from '@ai-collab/protocol';
import type { SessionType, PlanArtifactType } from '@ai-collab/protocol';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';
import { createSession, getSession, assertSessionOpen, getSessionArtifacts } from './session-service.js';
import type { GetSessionArtifactsDeps } from './session-service.js';
import type { Logger } from './types.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

interface LogCall {
  level: 'info' | 'warn' | 'error';
  obj: object;
  msg?: string;
}

function createMockLogger(): { logger: Logger; calls: LogCall[] } {
  const calls: LogCall[] = [];
  return {
    logger: {
      info: (obj: object, msg?: string) => calls.push({ level: 'info', obj, msg }),
      warn: (obj: object, msg?: string) => calls.push({ level: 'warn', obj, msg }),
      error: (obj: object, msg?: string) => calls.push({ level: 'error', obj, msg }),
    },
    calls,
  };
}

describe('createSession', () => {
  let repo: InMemorySessionRepository;

  beforeEach(() => {
    repo = new InMemorySessionRepository();
  });

  it('creates session with open state', async () => {
    const result = await createSession(repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state).toBe('open');
  });

  it('uses injected uuid generator', async () => {
    const fixedId = '550e8400-e29b-41d4-a716-446655440099';
    const result = await createSession(repo, { uuid: () => fixedId });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sessionId).toBe(fixedId);
  });

  it('uses injected now generator', async () => {
    const fixedTime = '2026-01-15T10:30:00.000Z';
    const result = await createSession(repo, { now: () => fixedTime });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.createdAt).toBe(fixedTime);
  });

  it('defaults produce valid UUID and ISO datetime', async () => {
    const result = await createSession(repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sessionId).toMatch(UUID_PATTERN);
    expect(result.data.createdAt).toMatch(ISO_DATETIME_PATTERN);
  });

  it('generates unique session IDs with defaults', async () => {
    const r1 = await createSession(repo);
    const r2 = await createSession(repo);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    if (!r1.ok || !r2.ok) return;
    expect(r1.data.sessionId).not.toBe(r2.data.sessionId);
  });

  it('session is persisted in repository', async () => {
    const result = await createSession(repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const found = await repo.findById(result.data.sessionId);
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    expect(found.data.sessionId).toBe(result.data.sessionId);
  });

  it('passes optional metadata through', async () => {
    const meta = { project: 'ai-collab', tag: 42 };
    const result = await createSession(repo, { metadata: meta });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.metadata).toEqual(meta);
  });

  it('omits metadata when not provided', async () => {
    const result = await createSession(repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).not.toHaveProperty('metadata');
  });

  it('returned session passes protocol validation', async () => {
    const result = await createSession(repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const parsed = Session.safeParse(result.data);
    expect(parsed.success).toBe(true);
  });

  it('maps CONFLICT to CONFLICT errorCode', async () => {
    const fixedId = '550e8400-e29b-41d4-a716-446655440001';
    const uuidGen = () => fixedId;
    await createSession(repo, { uuid: uuidGen });
    const result = await createSession(repo, { uuid: uuidGen });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('CONFLICT');
  });

  it('CONFLICT error message includes session ID', async () => {
    const fixedId = '550e8400-e29b-41d4-a716-446655440002';
    const uuidGen = () => fixedId;
    await createSession(repo, { uuid: uuidGen });
    const result = await createSession(repo, { uuid: uuidGen });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.message).toContain(fixedId);
  });

  // --- Logging tests (LOG-S) ---

  // LOG-S-1: successful creation logs session.create.success
  it('LOG-S-1: successful creation logs session.create.success', async () => {
    const { logger, calls } = createMockLogger();
    const fixedId = '550e8400-e29b-41d4-a716-446655440003';

    const result = await createSession(repo, { uuid: () => fixedId, logger });
    expect(result.ok).toBe(true);

    // Check success log
    const successLog = calls.find(c => (c.obj as any).event === 'session.create.success');
    expect(successLog).toBeDefined();
    expect(successLog?.level).toBe('info');
    expect((successLog?.obj as any).sessionId).toBe(fixedId);
  });

  // LOG-S-2: conflict logs session.create.failed
  it('LOG-S-2: conflict logs session.create.failed', async () => {
    const { logger, calls } = createMockLogger();
    const fixedId = '550e8400-e29b-41d4-a716-446655440004';

    await createSession(repo, { uuid: () => fixedId });
    const result = await createSession(repo, { uuid: () => fixedId, logger });
    expect(result.ok).toBe(false);

    const failureLog = calls.find(c => (c.obj as any).event === 'session.create.failed');
    expect(failureLog).toBeDefined();
    expect(failureLog?.level).toBe('warn');
    expect((failureLog?.obj as any).sessionId).toBe(fixedId);
    expect((failureLog?.obj as any).errorCode).toBe('CONFLICT');
  });
});

describe('getSession', () => {
  let repo: InMemorySessionRepository;

  beforeEach(() => {
    repo = new InMemorySessionRepository();
  });

  it('returns session for existing ID', async () => {
    const created = await createSession(repo);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await getSession(repo, created.data.sessionId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sessionId).toBe(created.data.sessionId);
    expect(result.data.state).toBe('open');
  });

  it('returns NOT_FOUND for missing session', async () => {
    const result = await getSession(repo, '550e8400-e29b-41d4-a716-446655440099');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  it('returns NOT_FOUND for invalid sessionId (empty string)', async () => {
    const result = await getSession(repo, '');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  it('NOT_FOUND error message includes session ID', async () => {
    const missingId = '550e8400-e29b-41d4-a716-446655440099';
    const result = await getSession(repo, missingId);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.message).toContain(missingId);
  });
});

describe('assertSessionOpen', () => {
  let repo: InMemorySessionRepository;

  beforeEach(() => {
    repo = new InMemorySessionRepository();
  });

  it('returns open session', async () => {
    const created = await createSession(repo);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await assertSessionOpen(repo, created.data.sessionId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state).toBe('open');
  });

  it('returns SESSION_CLOSED for closed session', async () => {
    const closedSession: SessionType = {
      sessionId: '550e8400-e29b-41d4-a716-446655440010',
      state: 'closed',
      createdAt: '2026-01-15T10:00:00.000Z',
      closedAt: '2026-01-15T11:00:00.000Z'
    };
    await repo.create(closedSession);

    const result = await assertSessionOpen(repo, closedSession.sessionId);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('SESSION_CLOSED');
  });

  it('returns NOT_FOUND for missing session', async () => {
    const result = await assertSessionOpen(repo, '550e8400-e29b-41d4-a716-446655440099');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  it('SESSION_CLOSED error message includes session ID', async () => {
    const sessionId = '550e8400-e29b-41d4-a716-446655440011';
    const closedSession: SessionType = {
      sessionId,
      state: 'closed',
      createdAt: '2026-01-15T10:00:00.000Z',
      closedAt: '2026-01-15T11:00:00.000Z'
    };
    await repo.create(closedSession);

    const result = await assertSessionOpen(repo, sessionId);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.message).toContain(sessionId);
  });
});

const TEST_SESSION_ID = 'test-session-id';
const TEST_ARTIFACT_ID = '550e8400-e29b-41d4-a716-446655440000';

function makePlanArtifact(overrides?: Partial<PlanArtifactType>): PlanArtifactType {
  return {
    artifactId: TEST_ARTIFACT_ID,
    artifactType: 'plan',
    sessionId: TEST_SESSION_ID,
    version: 1,
    createdAt: '2026-02-07T12:00:00.000Z',
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    problemSummary: 'Test problem',
    assumptions: [],
    unknowns: [],
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: {
        test: 'Test method',
        expectedIfTrue: 'Expected true',
        expectedIfFalse: 'Expected false',
      },
    }],
    steps: [],
    tags: [],
    ...overrides,
  };
}

describe('getSessionArtifacts', () => {
  let sessionRepo: InMemorySessionRepository;
  let artifactRepo: InMemoryArtifactRepository;
  let deps: GetSessionArtifactsDeps;

  beforeEach(async () => {
    sessionRepo = new InMemorySessionRepository();
    artifactRepo = new InMemoryArtifactRepository();
    deps = { sessionRepo, artifactRepo };

    // Create test session
    await sessionRepo.create({
      sessionId: TEST_SESSION_ID,
      state: 'open',
      createdAt: '2026-02-07T10:00:00.000Z',
    });
  });

  // SVC-SA1: Returns ordered artifacts for existing session
  it('SVC-SA1: returns artifacts sorted by createdAt ascending', async () => {
    // Arrange: create artifacts in non-sequential order
    const artifact1 = makePlanArtifact({
      artifactId: '550e8400-e29b-41d4-a716-446655440001',
      version: 1,
      createdAt: '2026-02-07T14:00:00.000Z', // Later
    });
    const artifact2 = makePlanArtifact({
      artifactId: '550e8400-e29b-41d4-a716-446655440002',
      version: 1,
      createdAt: '2026-02-07T12:00:00.000Z', // Earlier
    });
    const artifact3 = makePlanArtifact({
      artifactId: '550e8400-e29b-41d4-a716-446655440003',
      version: 1,
      createdAt: '2026-02-07T13:00:00.000Z', // Middle
    });

    // Insert in non-sorted order
    await artifactRepo.create(artifact1);
    await artifactRepo.create(artifact2);
    await artifactRepo.create(artifact3);

    const result = await getSessionArtifacts(deps, TEST_SESSION_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toHaveLength(3);
    // Assert ascending order by createdAt
    expect(result.data[0].createdAt).toBe('2026-02-07T12:00:00.000Z');
    expect(result.data[1].createdAt).toBe('2026-02-07T13:00:00.000Z');
    expect(result.data[2].createdAt).toBe('2026-02-07T14:00:00.000Z');
  });

  // SVC-SA2: Returns empty list for session with no artifacts
  it('SVC-SA2: returns empty array for session with no artifacts', async () => {
    const result = await getSessionArtifacts(deps, TEST_SESSION_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toHaveLength(0);
    expect(result.data).toEqual([]);
  });

  // SVC-SA3: Returns NOT_FOUND for missing session
  it('SVC-SA3: returns NOT_FOUND for missing session', async () => {
    const result = await getSessionArtifacts(deps, 'missing-session-id');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('NOT_FOUND');
  });

  // SVC-SA4: Returns VALIDATION_ERROR for invalid sessionId
  it('SVC-SA4: returns VALIDATION_ERROR for empty sessionId', async () => {
    const result = await getSessionArtifacts(deps, '');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
    expect(result.error.message).toContain('Invalid sessionId');
  });
});
