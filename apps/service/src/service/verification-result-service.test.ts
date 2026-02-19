import { describe, test, expect } from 'vitest';
import {
  createRunResult,
  getRunResult,
  listRunResults,
} from './verification-result-service.js';
import { InMemoryRunResultRepository } from '../repository/in-memory-run-result-repository.js';
import { InMemoryArtifactRepository } from '../repository/in-memory-artifact-repository.js';
import type { RunResultType } from '@ai-collab/protocol';
import type { Artifact } from '@ai-collab/protocol';

// ─── Fixtures ───────────────────────────────────────────────────────────────

const SESSION_ID = 'session-aaaa-0001-0000-000000000001';
const DECISION_ID = '550e8400-e29b-41d4-a716-446655440001';
const RUN_ID_1 = 'aaaaaaaa-0000-4000-a000-000000000001';
const RUN_ID_2 = 'aaaaaaaa-0000-4000-a000-000000000002';

function makeRunResult(overrides?: Partial<RunResultType>): RunResultType {
  return {
    sessionId: SESSION_ID,
    decisionArtifactId: DECISION_ID,
    runId: RUN_ID_1,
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

function makeDeps(opts?: { withDecision?: boolean; decisionVersion?: number }) {
  const runResultRepo = new InMemoryRunResultRepository();
  const artifactRepo = new InMemoryArtifactRepository();

  if (opts?.withDecision !== false) {
    const version = opts?.decisionVersion ?? 1;
    // Pre-populate artifact repository with the decision artifact
    void artifactRepo.create(makeDecisionArtifact(version));
  }

  return { runResultRepo, artifactRepo };
}

// ─── createRunResult ─────────────────────────────────────────────────────────

describe('createRunResult', () => {
  test('returns ok: true and persists a valid RunResult when artifact exists', async () => {
    const deps = makeDeps();
    const result = await createRunResult(deps, makeRunResult(), 1);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.runId).toBe(RUN_ID_1);
    expect(result.data.state).toBe('success');
  });

  test('returns VALIDATION_ERROR when RunResult shape is invalid', async () => {
    const deps = makeDeps();
    const result = await createRunResult(deps, { not: 'a run result' }, 1);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
  });

  test('returns REFERENCE_INVALID when decisionArtifactId does not exist', async () => {
    const deps = makeDeps({ withDecision: false });
    const result = await createRunResult(deps, makeRunResult(), 1);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
    expect(result.error.message).toContain(DECISION_ID);
  });

  test('returns REFERENCE_INVALID when decisionVersion does not match', async () => {
    const deps = makeDeps({ decisionVersion: 1 });
    // Request version 2 — only version 1 exists
    const result = await createRunResult(deps, makeRunResult(), 2);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('REFERENCE_INVALID');
  });

  test('returns CONFLICT on duplicate runId (write-once / INV-4)', async () => {
    const deps = makeDeps();
    const run = makeRunResult();

    // First write succeeds
    const first = await createRunResult(deps, run, 1);
    expect(first.ok).toBe(true);

    // Second write with same runId → CONFLICT
    const second = await createRunResult(deps, run, 1);
    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.error.errorCode).toBe('CONFLICT');
  });

  test('persists RunResult that can be retrieved after creation', async () => {
    const deps = makeDeps();
    await createRunResult(deps, makeRunResult(), 1);

    const fetched = await deps.runResultRepo.getRunResult(SESSION_ID, RUN_ID_1);
    expect(fetched.ok).toBe(true);
    if (!fetched.ok) return;
    expect(fetched.data.runId).toBe(RUN_ID_1);
  });

  test('REFERENCE_INVALID details include decisionArtifactId and version', async () => {
    const deps = makeDeps({ withDecision: false });
    const result = await createRunResult(deps, makeRunResult(), 1);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.details?.['decisionArtifactId']).toBe(DECISION_ID);
    expect(result.error.details?.['decisionVersion']).toBe(1);
  });
});

// ─── getRunResult ─────────────────────────────────────────────────────────────

describe('getRunResult', () => {
  test('returns ok: true with the RunResult when it exists', async () => {
    const deps = makeDeps();
    await createRunResult(deps, makeRunResult(), 1);

    const result = await getRunResult(deps, SESSION_ID, RUN_ID_1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.runId).toBe(RUN_ID_1);
  });

  test('returns RUN_NOT_FOUND when runId does not exist', async () => {
    const deps = makeDeps();
    const result = await getRunResult(deps, SESSION_ID, RUN_ID_1);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('RUN_NOT_FOUND');
  });

  test('returns RUN_NOT_FOUND when runId belongs to a different session', async () => {
    const deps = makeDeps();
    await createRunResult(deps, makeRunResult(), 1);

    const result = await getRunResult(deps, 'other-session-id', RUN_ID_1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('RUN_NOT_FOUND');
  });
});

// ─── listRunResults ───────────────────────────────────────────────────────────

describe('listRunResults', () => {
  test('returns empty array when no runs exist for the session', async () => {
    const deps = makeDeps();
    const result = await listRunResults(deps, SESSION_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toEqual([]);
  });

  test('returns all RunResults for the session', async () => {
    const deps = makeDeps();
    await createRunResult(deps, makeRunResult({ runId: RUN_ID_1, startedAt: '2026-02-19T10:00:00.000Z' }), 1);
    await createRunResult(deps, makeRunResult({ runId: RUN_ID_2, startedAt: '2026-02-19T10:01:00.000Z' }), 1);

    const result = await listRunResults(deps, SESSION_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toHaveLength(2);
  });

  test('results are ordered by startedAt ascending', async () => {
    const deps = makeDeps();
    // Insert in reverse order
    await createRunResult(deps, makeRunResult({ runId: RUN_ID_2, startedAt: '2026-02-19T10:01:00.000Z' }), 1);
    await createRunResult(deps, makeRunResult({ runId: RUN_ID_1, startedAt: '2026-02-19T10:00:00.000Z' }), 1);

    const result = await listRunResults(deps, SESSION_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data[0]?.runId).toBe(RUN_ID_1);
    expect(result.data[1]?.runId).toBe(RUN_ID_2);
  });

  test('does not return runs from a different session', async () => {
    const runResultRepo = new InMemoryRunResultRepository();
    const artifactRepo = new InMemoryArtifactRepository();

    // Create artifact for session A
    await artifactRepo.create(makeDecisionArtifact(1));
    const depsA = { runResultRepo, artifactRepo };
    await createRunResult(depsA, makeRunResult({ sessionId: SESSION_ID }), 1);

    // List for a different session
    const result = await listRunResults({ runResultRepo }, 'other-session-id');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toHaveLength(0);
  });
});
