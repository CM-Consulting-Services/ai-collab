import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { Session as SessionType } from '@ai-collab/protocol';
import type { PlanArtifactType } from '@ai-collab/protocol';
import { FileSessionRepository } from './file-session-repository.js';
import { FileArtifactRepository } from './file-artifact-repository.js';

const SESSION_ID = 'restart-test-session';
const ARTIFACT_ID = '00000000-0000-4000-a000-000000000099';

function makeSession(overrides: Partial<SessionType> = {}): SessionType {
  return {
    sessionId: SESSION_ID,
    state: 'open',
    createdAt: '2026-02-08T00:00:00.000Z',
    ...overrides,
  } as SessionType;
}

function makePlan(overrides: Partial<PlanArtifactType> = {}): PlanArtifactType {
  return {
    artifactId: ARTIFACT_ID,
    artifactType: 'plan',
    sessionId: SESSION_ID,
    version: 1,
    createdAt: '2026-02-08T01:00:00.000Z',
    model: { vendor: 'test-vendor', name: 'test-model' },
    tags: [],
    problemSummary: 'Restart survival test',
    assumptions: [],
    unknowns: [],
    hypotheses: [{
      id: 'h1',
      statement: 'Data survives restart',
      falsification: {
        test: 'Create then recreate instance',
        expectedIfTrue: 'Data found',
        expectedIfFalse: 'NOT_FOUND',
      },
    }],
    steps: [],
    ...overrides,
  } as PlanArtifactType;
}

describe('WBS 5.2.1: Restart Survival', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'durability-'));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  // RST-1: Session survives repo instance destruction and recreation
  test('RST-1: session persists across repo instances', async () => {
    const session = makeSession();

    // Phase 1: Write with first instance
    const repo1 = new FileSessionRepository(tmpDir);
    const createResult = await repo1.create(session);
    expect(createResult.ok).toBe(true);

    // Phase 2: Destroy reference (simulate restart)
    // repo1 goes out of scope — no cleanup needed

    // Phase 3: Read with fresh instance, same directory
    const repo2 = new FileSessionRepository(tmpDir);
    const findResult = await repo2.findById(session.sessionId);
    expect(findResult.ok).toBe(true);
    if (findResult.ok) {
      expect(findResult.data.sessionId).toBe(session.sessionId);
      expect(findResult.data.state).toBe('open');
      expect(findResult.data.createdAt).toBe(session.createdAt);
    }
  });

  // RST-2: Artifact survives repo instance destruction and recreation
  test('RST-2: artifact persists across repo instances', async () => {
    const plan = makePlan();

    // Phase 1: Write
    const repo1 = new FileArtifactRepository(tmpDir);
    const createResult = await repo1.create(plan);
    expect(createResult.ok).toBe(true);

    // Phase 2: Fresh instance
    const repo2 = new FileArtifactRepository(tmpDir);
    const findResult = await repo2.findById(plan.artifactId, plan.version);
    expect(findResult.ok).toBe(true);
    if (findResult.ok) {
      expect(findResult.data.artifactId).toBe(plan.artifactId);
      expect(findResult.data.artifactType).toBe('plan');
      expect(findResult.data.version).toBe(1);
    }
  });

  // RST-3: Multiple artifacts and sessions survive, including queries
  test('RST-3: session artifacts query works across instances', async () => {
    const session = makeSession();
    const plan1 = makePlan({ version: 1, createdAt: '2026-02-08T01:00:00.000Z' });
    const plan2 = makePlan({
      artifactId: '00000000-0000-4000-a000-000000000098',
      version: 1,
      createdAt: '2026-02-08T02:00:00.000Z',
    });

    // Phase 1: Write multiple items
    const sessionRepo1 = new FileSessionRepository(tmpDir);
    const artifactRepo1 = new FileArtifactRepository(tmpDir);
    await sessionRepo1.create(session);
    await artifactRepo1.create(plan1);
    await artifactRepo1.create(plan2);

    // Phase 2: Fresh instances, verify queries
    const artifactRepo2 = new FileArtifactRepository(tmpDir);
    const queryResult = await artifactRepo2.findBySessionId(SESSION_ID);
    expect(queryResult.ok).toBe(true);
    if (queryResult.ok) {
      expect(queryResult.data).toHaveLength(2);
      // Verify ordering preserved (createdAt ascending)
      expect(queryResult.data[0].createdAt).toBe('2026-02-08T01:00:00.000Z');
      expect(queryResult.data[1].createdAt).toBe('2026-02-08T02:00:00.000Z');
      // Verify correct artifact IDs
      expect(queryResult.data[0].artifactId).toBe(ARTIFACT_ID);
      expect(queryResult.data[1].artifactId).toBe('00000000-0000-4000-a000-000000000098');
    }
  });

  // RST-4: Session update (save) survives restart
  test('RST-4: saved session state persists across instances', async () => {
    const session = makeSession({ state: 'open' });

    // Phase 1: Create then update
    const repo1 = new FileSessionRepository(tmpDir);
    await repo1.create(session);
    await repo1.save({
      ...session,
      state: 'closed',
      closedAt: '2026-02-08T12:00:00.000Z',
    } as SessionType);

    // Phase 2: Fresh instance reads latest state
    const repo2 = new FileSessionRepository(tmpDir);
    const findResult = await repo2.findById(session.sessionId);
    expect(findResult.ok).toBe(true);
    if (findResult.ok) {
      expect(findResult.data.state).toBe('closed');
    }
  });

  // RST-5: exists() works across instances
  test('RST-5: artifact exists check works across instances', async () => {
    const plan = makePlan();

    const repo1 = new FileArtifactRepository(tmpDir);
    await repo1.create(plan);

    const repo2 = new FileArtifactRepository(tmpDir);
    expect(await repo2.exists(plan.artifactId, plan.version)).toBe(true);
    expect(await repo2.exists(plan.artifactId, 999)).toBe(false);
  });

  // RST-6: findAllVersions works across instances
  test('RST-6: findAllVersions works across instances', async () => {
    const v1 = makePlan({ version: 1 });
    const v2 = makePlan({ version: 2, createdAt: '2026-02-08T02:00:00.000Z' });

    const repo1 = new FileArtifactRepository(tmpDir);
    await repo1.create(v1);
    await repo1.create(v2);

    const repo2 = new FileArtifactRepository(tmpDir);
    const versions = await repo2.findAllVersions(ARTIFACT_ID);
    expect(versions).toHaveLength(2);
    expect(versions[0].version).toBe(1);
    expect(versions[1].version).toBe(2);
  });
});

describe('WBS 5.2.2: Write Integrity', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'write-integrity-'));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  // WRI-1: Orphaned .tmp file alongside committed session does not corrupt read
  // Uses repo's real temp naming: ${filePath}.tmp (file-session-repository.ts:L27)
  test('WRI-1: orphaned .tmp file does not affect session reads', async () => {
    const session = makeSession();
    const repo = new FileSessionRepository(tmpDir);
    await repo.create(session);

    // Simulate interrupted write: leave orphaned .tmp file
    // using the repo's actual temp naming convention: ${filePath}.tmp
    const sessionsDir = join(tmpDir, 'sessions');
    const committedPath = join(sessionsDir, `${encodeURIComponent(SESSION_ID)}.json`);
    const tmpFile = `${committedPath}.tmp`;
    await writeFile(tmpFile, '{"corrupt": "partial write"}', 'utf-8');

    // Read should return committed data, ignoring .tmp
    const result = await repo.findById(session.sessionId);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.sessionId).toBe(SESSION_ID);
      expect(result.data.state).toBe('open');
    }
  });

  // WRI-2: Orphaned .tmp files don't appear in artifact queries
  // Uses repo's real temp naming: ${filePath}.tmp (file-artifact-repository.ts:L28)
  test('WRI-2: orphaned .tmp files excluded from artifact queries', async () => {
    const plan = makePlan();
    const repo = new FileArtifactRepository(tmpDir);
    await repo.create(plan);

    // Simulate interrupted writes using the repo's actual temp naming convention
    const artifactsDir = join(tmpDir, 'artifacts');
    // Orphan for the same artifact (mid-write of same version)
    await writeFile(
      join(artifactsDir, `${ARTIFACT_ID}_v1.json.tmp`),
      '{"corrupt": true}',
      'utf-8',
    );
    // Orphan for a different artifact (mid-write of a new artifact)
    await writeFile(
      join(artifactsDir, 'ghost_v1.json.tmp'),
      '{"corrupt": true}',
      'utf-8',
    );

    // findBySessionId should only return committed artifact
    const sessionResult = await repo.findBySessionId(SESSION_ID);
    expect(sessionResult.ok).toBe(true);
    if (sessionResult.ok) {
      expect(sessionResult.data).toHaveLength(1);
      expect(sessionResult.data[0].artifactId).toBe(ARTIFACT_ID);
    }

    // findAllVersions should only return committed version
    const versionsResult = await repo.findAllVersions(ARTIFACT_ID);
    expect(versionsResult).toHaveLength(1);
    expect(versionsResult[0].version).toBe(1);
  });

  // WRI-3: Repeated save produces valid JSON and final read reflects last write
  test('WRI-3: save() atomic write produces valid JSON', async () => {
    const session = makeSession();
    const repo = new FileSessionRepository(tmpDir);
    await repo.create(session);

    // Rapid successive saves
    for (let i = 0; i < 5; i++) {
      const state = i % 2 === 0 ? 'open' : 'closed';
      await repo.save({
        ...session,
        state,
        ...(state === 'closed' ? { closedAt: '2026-02-08T12:00:00.000Z' } : {}),
      } as SessionType);
    }

    // Final state should be consistent (last write: i=4, open)
    const result = await repo.findById(session.sessionId);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.state).toBe('open');
    }
  });
});
