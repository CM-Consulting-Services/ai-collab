/**
 * Integration tests for traceability: causal chain assembly and supersession audit logging.
 *
 * Covers:
 *  - Causal chain assembly includes decision nodes with correct artifactId/version
 *  - Causal chain assembly includes run result nodes with correct runId
 *  - Partial chain rejected when artifact reference missing (NOT_FOUND / REFERENCE_INVALID)
 *  - Supersession audit log entry contains all required structured fields
 *  - Immutability: prior artifact versions unchanged after supersession
 */
import { describe, test, expect, beforeEach } from 'vitest';
import { getCausalChain } from './verification-result-service.js';
import { updateDecision } from './decision-service.js';
import type { UpdateDecisionDeps, AuditLogService, DecisionSupersessionEvent } from './decision-service.js';
import { createDecision } from './decision-service.js';
import type { CreateDecisionDeps, CreateDecisionInput } from './decision-service.js';
import { createSession } from './session-service.js';
import { createPlan } from './plan-service.js';
import type { CreatePlanInput } from './plan-service.js';
import {
  InMemorySessionRepository,
  InMemoryArtifactRepository,
  InMemoryRunResultRepository,
} from '../repository/index.js';
import type { VerificationResultServiceDeps } from './verification-result-service.js';
import type { RunResultType, ChainNode } from '@ai-collab/protocol';

// ─── Fixtures ────────────────────────────────────────────────────────────────

const FIXED_TIME = '2026-02-19T10:00:00.000Z';
const SESSION_ID = '550e8400-e29b-41d4-a716-000000000011';
const PLAN_ID = '660e8400-e29b-41d4-a716-000000000011';
const DECISION_ID = '770e8400-e29b-41d4-a716-000000000011';
const RUN_ID_1 = 'aaaaaaaa-1111-4000-a000-000000000001';
const RUN_ID_2 = 'aaaaaaaa-2222-4000-a000-000000000002';

function makePlanInput(): CreatePlanInput {
  return {
    sessionId: SESSION_ID,
    artifactId: PLAN_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    problemSummary: 'Test problem',
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: {
        test: 'Test check',
        expectedIfTrue: 'True result',
        expectedIfFalse: 'False result',
      },
    }],
  };
}

function makeDecisionInput(overrides?: Partial<CreateDecisionInput>): CreateDecisionInput {
  return {
    sessionId: SESSION_ID,
    artifactId: DECISION_ID,
    version: 1,
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    decision: 'Proceed with hypothesis h1',
    rationale: 'Evidence supports the hypothesis',
    considered: [{ artifactId: PLAN_ID, version: 1 }],
    ...overrides,
  };
}

function makeRunResult(runId: string, overrides?: Partial<RunResultType>): RunResultType {
  return {
    sessionId: SESSION_ID,
    decisionArtifactId: DECISION_ID,
    runId,
    state: 'success',
    commands: ['npm test'],
    outputs: [{
      command: 'npm test',
      exitCode: 0,
      stdout: 'All tests passed',
      stderr: '',
      durationMs: 1000,
    }],
    startedAt: FIXED_TIME,
    completedAt: FIXED_TIME,
    ...overrides,
  };
}

// ─── Shared setup ─────────────────────────────────────────────────────────────

async function buildRepos() {
  const sessionRepo = new InMemorySessionRepository();
  const artifactRepo = new InMemoryArtifactRepository();
  const runResultRepo = new InMemoryRunResultRepository();

  await createSession(sessionRepo, {
    uuid: () => SESSION_ID,
    now: () => FIXED_TIME,
  });

  await createPlan(
    { sessionRepo, artifactRepo, now: () => FIXED_TIME },
    makePlanInput()
  );

  return { sessionRepo, artifactRepo, runResultRepo };
}

// ─── Causal chain assembly ────────────────────────────────────────────────────

describe('getCausalChain', () => {
  let artifactRepo: InMemoryArtifactRepository;
  let runResultRepo: InMemoryRunResultRepository;
  let deps: VerificationResultServiceDeps;

  beforeEach(async () => {
    const repos = await buildRepos();
    artifactRepo = repos.artifactRepo;
    runResultRepo = repos.runResultRepo;
    deps = { runResultRepo, artifactRepo };

    // Create decision v1
    await createDecision(
      { sessionRepo: repos.sessionRepo, artifactRepo, now: () => FIXED_TIME },
      makeDecisionInput()
    );
  });

  test('causal chain includes decision node with correct artifactId and version', async () => {
    const result = await getCausalChain(deps, SESSION_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const decisionNode = result.data.nodes.find(
      n => n.artifactId === DECISION_ID && n.version === 1
    );
    expect(decisionNode).toBeDefined();
    expect(decisionNode?.artifactType).toBe('decision');
  });

  test('causal chain includes run result node with correct runId when decision has runResultId', async () => {
    // Seed a run result
    await runResultRepo.createRunResult(makeRunResult(RUN_ID_1));

    // Update decision v2 with the run as evidence
    await updateDecision(
      { artifactRepo, runResultRepo, now: () => FIXED_TIME },
      { targetArtifactId: DECISION_ID, targetVersion: 2, evidenceRunId: RUN_ID_1 }
    );

    const result = await getCausalChain(deps, SESSION_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // Should have decision v1, decision v2, and a run node for RUN_ID_1
    const runNode = result.data.nodes.find(n => n.runId === RUN_ID_1);
    expect(runNode).toBeDefined();
    expect(runNode?.runId).toBe(RUN_ID_1);
  });

  test('causal chain sessionId matches requested sessionId', async () => {
    const result = await getCausalChain(deps, SESSION_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sessionId).toBe(SESSION_ID);
  });

  test('causal chain retrievedAt is a valid ISO datetime string', async () => {
    const result = await getCausalChain(deps, SESSION_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(() => new Date(result.data.retrievedAt)).not.toThrow();
    expect(result.data.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test('causal chain for session with no decisions returns empty nodes array', async () => {
    // Use a different session with no decisions
    const emptySession = '550e8400-e29b-41d4-a716-000000000099';
    const emptyRepos = await buildRepos();
    // Override session but use a fresh one with no artifacts
    const freshSessionRepo = new InMemorySessionRepository();
    const freshArtifactRepo = new InMemoryArtifactRepository();
    const freshRunResultRepo = new InMemoryRunResultRepository();
    await createSession(freshSessionRepo, { uuid: () => emptySession, now: () => FIXED_TIME });

    const freshDeps: VerificationResultServiceDeps = {
      runResultRepo: freshRunResultRepo,
      artifactRepo: freshArtifactRepo,
    };

    const result = await getCausalChain(freshDeps, emptySession);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.nodes).toHaveLength(0);
  });

  // M-1 (Fail Closed): Partial chains must NOT be returned
  test('REFERENCE_INVALID returned when decision runResultId references non-existent run', async () => {
    // Manually create a decision v2 that has a dangling runResultId
    // We use a direct repo write to bypass service validation
    const danglingRunId = 'ffffffff-ffff-4000-a000-000000000001';

    // Patch: update decision citing a non-existent run by directly injecting
    // We bypass the runResult lookup by using a repo that has no run
    const brokenRunResultRepo = new InMemoryRunResultRepository();
    // Don't create the run result that the decision references

    // Create the decision v2 with runResultId pointing to a missing run
    // using raw artifact repo write (bypassing service validation of run existence)
    const decisionV2 = {
      sessionId: SESSION_ID,
      artifactId: DECISION_ID,
      version: 2,
      supersedesVersion: 1,
      artifactType: 'decision' as const,
      createdAt: FIXED_TIME,
      model: { vendor: 'anthropic', name: 'claude-3-opus' },
      decision: 'Proceed with hypothesis h1',
      rationale: 'Evidence supports the hypothesis',
      considered: [{ artifactId: PLAN_ID, version: 1 }],
      closesSession: false,
      runResultId: danglingRunId,
      tags: [],
    };
    await artifactRepo.create(decisionV2);

    const brokenDeps: VerificationResultServiceDeps = {
      runResultRepo: brokenRunResultRepo,
      artifactRepo,
    };

    const result = await getCausalChain(brokenDeps, SESSION_ID);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
    expect(result.error.message).toContain(danglingRunId);
  });

  test('multiple decision versions all appear as chain nodes', async () => {
    await runResultRepo.createRunResult(makeRunResult(RUN_ID_1));
    await runResultRepo.createRunResult(makeRunResult(RUN_ID_2));

    // v2 supersedes v1 with evidence
    await updateDecision(
      { artifactRepo, runResultRepo, now: () => FIXED_TIME },
      { targetArtifactId: DECISION_ID, targetVersion: 2, evidenceRunId: RUN_ID_1 }
    );
    // v3 supersedes v2 with more evidence
    await updateDecision(
      { artifactRepo, runResultRepo, now: () => FIXED_TIME },
      { targetArtifactId: DECISION_ID, targetVersion: 3, evidenceRunId: RUN_ID_2 }
    );

    const result = await getCausalChain(deps, SESSION_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // Expect nodes for v1, v2 + its run, v3 + its run
    const decisionNodes = result.data.nodes.filter(n => n.artifactType === 'decision');
    const runNodes = result.data.nodes.filter(n => n.runId !== undefined);

    // All 3 decision versions are present
    expect(decisionNodes.some(n => n.version === 1)).toBe(true);
    expect(decisionNodes.some(n => n.version === 2)).toBe(true);
    expect(decisionNodes.some(n => n.version === 3)).toBe(true);

    // Both run nodes are present
    expect(runNodes.some(n => n.runId === RUN_ID_1)).toBe(true);
    expect(runNodes.some(n => n.runId === RUN_ID_2)).toBe(true);
  });
});

// ─── Immutability tests ───────────────────────────────────────────────────────

describe('Immutability: prior artifact versions unchanged after supersession', () => {
  test('decision v1 data unchanged after v2 is created via updateDecision', async () => {
    const { sessionRepo, artifactRepo, runResultRepo } = await buildRepos();

    await createDecision(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      makeDecisionInput()
    );

    // Take a snapshot of v1 before supersession
    const v1Before = await artifactRepo.findById(DECISION_ID, 1);
    expect(v1Before.ok).toBe(true);
    if (!v1Before.ok) return;
    const v1Snapshot = JSON.parse(JSON.stringify(v1Before.data));

    // Create v2 superseding v1
    const updateResult = await updateDecision(
      { artifactRepo, runResultRepo, now: () => FIXED_TIME },
      { targetArtifactId: DECISION_ID, targetVersion: 2 }
    );
    expect(updateResult.ok).toBe(true);

    // v1 must be byte-identical to the snapshot
    const v1After = await artifactRepo.findById(DECISION_ID, 1);
    expect(v1After.ok).toBe(true);
    if (!v1After.ok) return;
    expect(v1After.data).toEqual(v1Snapshot);
  });

  test('decision v1 decision field unchanged after v2 supersedes it', async () => {
    const { sessionRepo, artifactRepo, runResultRepo } = await buildRepos();

    await createDecision(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      makeDecisionInput({ decision: 'Original decision text' })
    );

    await updateDecision(
      { artifactRepo, runResultRepo, now: () => FIXED_TIME },
      { targetArtifactId: DECISION_ID, targetVersion: 2 }
    );

    const v1 = await artifactRepo.findById(DECISION_ID, 1);
    expect(v1.ok).toBe(true);
    if (!v1.ok) return;
    expect((v1.data as any).decision).toBe('Original decision text');
  });

  test('v1 supersedesVersion remains undefined after v2 supersedes it', async () => {
    const { sessionRepo, artifactRepo, runResultRepo } = await buildRepos();

    await createDecision(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      makeDecisionInput()
    );

    await updateDecision(
      { artifactRepo, runResultRepo, now: () => FIXED_TIME },
      { targetArtifactId: DECISION_ID, targetVersion: 2 }
    );

    const v1 = await artifactRepo.findById(DECISION_ID, 1);
    expect(v1.ok).toBe(true);
    if (!v1.ok) return;
    // v1 must not have been mutated to reference v2
    expect((v1.data as any).supersedesVersion).toBeUndefined();
  });
});

// ─── Supersession audit log tests ────────────────────────────────────────────

describe('Supersession audit log', () => {
  let artifactRepo: InMemoryArtifactRepository;
  let runResultRepo: InMemoryRunResultRepository;
  let sessionRepo: InMemorySessionRepository;

  beforeEach(async () => {
    const repos = await buildRepos();
    artifactRepo = repos.artifactRepo;
    runResultRepo = repos.runResultRepo;
    sessionRepo = repos.sessionRepo;

    await createDecision(
      { sessionRepo, artifactRepo, now: () => FIXED_TIME },
      makeDecisionInput()
    );
  });

  function captureAuditLog(): { service: AuditLogService; events: DecisionSupersessionEvent[] } {
    const events: DecisionSupersessionEvent[] = [];
    const service: AuditLogService = {
      logDecisionSupersession: (event) => events.push(event),
    };
    return { service, events };
  }

  test('DECISION_SUPERSESSION event emitted when updateDecision succeeds', async () => {
    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    const result = await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
    });
    expect(result.ok).toBe(true);

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('DECISION_SUPERSESSION');
  });

  test('audit event contains predecessorArtifactId matching targetArtifactId', async () => {
    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(deps, { targetArtifactId: DECISION_ID, targetVersion: 2 });

    expect(events[0].predecessorArtifactId).toBe(DECISION_ID);
  });

  test('audit event contains successorArtifactId matching the updated artifact', async () => {
    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    const result = await updateDecision(deps, { targetArtifactId: DECISION_ID, targetVersion: 2 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(events[0].successorArtifactId).toBe(result.data.artifactId);
    expect(events[0].successorArtifactId).toBe(DECISION_ID);
  });

  test('audit event predecessorVersion is one less than successorVersion', async () => {
    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(deps, { targetArtifactId: DECISION_ID, targetVersion: 2 });

    expect(events[0].predecessorVersion).toBe(1);
    expect(events[0].successorVersion).toBe(2);
  });

  test('audit event contains evidenceRunId when provided', async () => {
    await runResultRepo.createRunResult(makeRunResult(RUN_ID_1));

    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(deps, {
      targetArtifactId: DECISION_ID,
      targetVersion: 2,
      evidenceRunId: RUN_ID_1,
    });

    expect(events[0].evidenceRunId).toBe(RUN_ID_1);
  });

  test('audit event evidenceRunId is undefined when no run cited', async () => {
    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(deps, { targetArtifactId: DECISION_ID, targetVersion: 2 });

    expect(events[0].evidenceRunId).toBeUndefined();
  });

  test('audit event timestamp is a non-empty string', async () => {
    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(deps, { targetArtifactId: DECISION_ID, targetVersion: 2 });

    expect(typeof events[0].timestamp).toBe('string');
    expect(events[0].timestamp.length).toBeGreaterThan(0);
  });

  test('no audit event emitted when updateDecision fails (prior version not found)', async () => {
    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    const unknownId = '880e8400-e29b-41d4-a716-446655440000';
    const result = await updateDecision(deps, { targetArtifactId: unknownId, targetVersion: 2 });
    expect(result.ok).toBe(false);

    expect(events).toHaveLength(0);
  });

  test('audit event all required fields present', async () => {
    const { service, events } = captureAuditLog();
    const deps: UpdateDecisionDeps = { artifactRepo, runResultRepo, now: () => FIXED_TIME, auditLog: service };

    await updateDecision(deps, { targetArtifactId: DECISION_ID, targetVersion: 2 });

    const event = events[0];
    // Assert all required structured fields are present and correctly typed
    expect(event).toMatchObject({
      eventType: 'DECISION_SUPERSESSION',
      predecessorArtifactId: expect.any(String),
      successorArtifactId: expect.any(String),
      predecessorVersion: expect.any(Number),
      successorVersion: expect.any(Number),
      timestamp: expect.any(String),
    });
  });
});
