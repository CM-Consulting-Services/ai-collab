import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { Artifact } from '@ai-collab/protocol';
import type { PlanArtifactType, CritiqueArtifactType, DecisionArtifactType } from '@ai-collab/protocol';
import { FileArtifactRepository } from './file-artifact-repository.js';

const BASE_MODEL = { vendor: 'test-vendor', name: 'test-model' };
const SESSION_ID = 'test-session-1';
const ARTIFACT_ID = '00000000-0000-4000-a000-000000000001';
const ARTIFACT_ID_2 = '00000000-0000-4000-a000-000000000002';
const ARTIFACT_ID_3 = '00000000-0000-4000-a000-000000000003';

function makePlan(overrides: Partial<PlanArtifactType> = {}): PlanArtifactType {
  return {
    artifactId: ARTIFACT_ID,
    artifactType: 'plan',
    sessionId: SESSION_ID,
    version: 1,
    createdAt: '2026-02-01T00:00:00.000Z',
    model: BASE_MODEL,
    tags: [],
    problemSummary: 'Test problem',
    assumptions: [],
    unknowns: [],
    hypotheses: [{
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: {
        test: 'Run test',
        expectedIfTrue: 'Passes',
        expectedIfFalse: 'Fails',
      },
    }],
    steps: [],
    ...overrides,
  } as PlanArtifactType;
}

function makeCritique(overrides: Partial<CritiqueArtifactType> = {}): CritiqueArtifactType {
  return {
    artifactId: ARTIFACT_ID_2,
    artifactType: 'critique',
    sessionId: SESSION_ID,
    version: 1,
    createdAt: '2026-02-01T01:00:00.000Z',
    model: BASE_MODEL,
    tags: [],
    target: { artifactId: ARTIFACT_ID, version: 1 },
    summary: 'Test critique summary',
    findings: [{
      id: 'f1',
      category: 'risk',
      statement: 'Test finding',
      severity: 'medium',
    }],
    ...overrides,
  } as CritiqueArtifactType;
}

function makeDecision(overrides: Partial<DecisionArtifactType> = {}): DecisionArtifactType {
  return {
    artifactId: ARTIFACT_ID_3,
    artifactType: 'decision',
    sessionId: SESSION_ID,
    version: 1,
    createdAt: '2026-02-01T02:00:00.000Z',
    model: BASE_MODEL,
    tags: [],
    decision: 'Test decision',
    rationale: 'Test rationale',
    considered: [{ artifactId: ARTIFACT_ID, version: 1 }],
    closesSession: false,
    ...overrides,
  } as DecisionArtifactType;
}

describe('FileArtifactRepository', () => {
  let tmpDir: string;
  let repo: FileArtifactRepository;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'file-artifact-repo-'));
    repo = new FileArtifactRepository(tmpDir);
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  describe('create', () => {
    it('creates a new artifact and returns ok with data', async () => {
      const plan = makePlan();
      const result = await repo.create(plan);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual(plan);
      }
    });

    it('returns the exact artifact data that was passed in', async () => {
      const plan = makePlan({ metadata: { key: 'value' } });
      const result = await repo.create(plan);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.artifactId).toBe(plan.artifactId);
        expect(result.data.artifactType).toBe('plan');
        expect(result.data.sessionId).toBe(plan.sessionId);
        expect(result.data.version).toBe(plan.version);
        expect(result.data.createdAt).toBe(plan.createdAt);
        expect(result.data.metadata).toEqual({ key: 'value' });
      }
    });

    it('supports creating multiple artifacts with different IDs', async () => {
      const a1 = makePlan({ artifactId: ARTIFACT_ID });
      const a2 = makePlan({ artifactId: ARTIFACT_ID_2 });
      const r1 = await repo.create(a1);
      const r2 = await repo.create(a2);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
    });

    it('supports creating multiple versions of the same artifactId', async () => {
      const v1 = makePlan({ artifactId: ARTIFACT_ID, version: 1 });
      const v2 = makePlan({
        artifactId: ARTIFACT_ID,
        version: 2,
        supersedesVersion: 1,
        createdAt: '2026-02-01T01:00:00.000Z',
      });
      const r1 = await repo.create(v1);
      const r2 = await repo.create(v2);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
    });

    it('returns CONFLICT for duplicate artifactId + version', async () => {
      const plan = makePlan();
      await repo.create(plan);
      const result = await repo.create(plan);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('CONFLICT');
        expect(result.error.message.length).toBeGreaterThan(0);
      }
    });

    it('does not mutate the input artifact object', async () => {
      const plan = makePlan();
      const original = { ...plan };
      await repo.create(plan);
      expect(plan).toEqual(original);
    });

    it('supports all artifact types (plan)', async () => {
      const plan = makePlan();
      const result = await repo.create(plan);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.artifactType).toBe('plan');
      }
    });

    it('supports all artifact types (critique)', async () => {
      const critique = makeCritique();
      const result = await repo.create(critique);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.artifactType).toBe('critique');
      }
    });

    it('supports all artifact types (decision)', async () => {
      const decision = makeDecision();
      const result = await repo.create(decision);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.artifactType).toBe('decision');
      }
    });
  });

  describe('findById', () => {
    it('returns NOT_FOUND when artifact does not exist', async () => {
      const result = await repo.findById(ARTIFACT_ID, 1);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('NOT_FOUND');
        expect(result.error.message.length).toBeGreaterThan(0);
      }
    });

    it('returns NOT_FOUND for correct artifactId but wrong version', async () => {
      await repo.create(makePlan({ version: 1 }));
      const result = await repo.findById(ARTIFACT_ID, 2);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('NOT_FOUND');
      }
    });

    it('returns stored artifact when present', async () => {
      const plan = makePlan();
      await repo.create(plan);
      const result = await repo.findById(ARTIFACT_ID, 1);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual(plan);
      }
    });

    it('round-trip: create then findById returns same data', async () => {
      const plan = makePlan({ metadata: { x: 1 } });
      await repo.create(plan);
      const result = await repo.findById(plan.artifactId, plan.version);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual(plan);
      }
    });

    it('returns a copy that does not share identity with internal storage', async () => {
      const plan = makePlan();
      await repo.create(plan);
      const r1 = await repo.findById(ARTIFACT_ID, 1);
      const r2 = await repo.findById(ARTIFACT_ID, 1);
      expect(r1.ok && r2.ok).toBe(true);
      if (r1.ok && r2.ok) {
        expect(r1.data).toEqual(r2.data);
        expect(r1.data).not.toBe(r2.data);
      }
    });

    it('retrieves correct version when multiple versions exist', async () => {
      const v1 = makePlan({ version: 1, problemSummary: 'Version 1' });
      const v2 = makePlan({
        version: 2,
        supersedesVersion: 1,
        problemSummary: 'Version 2',
        createdAt: '2026-02-01T01:00:00.000Z',
      });
      await repo.create(v1);
      await repo.create(v2);

      const r1 = await repo.findById(ARTIFACT_ID, 1);
      const r2 = await repo.findById(ARTIFACT_ID, 2);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      if (r1.ok && r2.ok) {
        expect((r1.data as PlanArtifactType).problemSummary).toBe('Version 1');
        expect((r2.data as PlanArtifactType).problemSummary).toBe('Version 2');
      }
    });
  });

  describe('findBySessionId', () => {
    it('returns empty array for session with no artifacts', async () => {
      const result = await repo.findBySessionId('nonexistent-session');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual([]);
      }
    });

    it('returns artifacts belonging to session', async () => {
      const plan = makePlan();
      const critique = makeCritique();
      await repo.create(plan);
      await repo.create(critique);
      const result = await repo.findBySessionId(SESSION_ID);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(2);
      }
    });

    it('does not return artifacts from other sessions', async () => {
      const inSession = makePlan({ sessionId: SESSION_ID });
      const otherSession = makeCritique({ sessionId: 'other-session' });
      await repo.create(inSession);
      await repo.create(otherSession);
      const result = await repo.findBySessionId(SESSION_ID);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(1);
        expect(result.data[0].artifactId).toBe(ARTIFACT_ID);
      }
    });

    it('returns artifacts ordered by createdAt ascending for distinct timestamps', async () => {
      const late = makePlan({
        artifactId: ARTIFACT_ID,
        createdAt: '2026-02-01T03:00:00.000Z',
      });
      const early = makeCritique({
        artifactId: ARTIFACT_ID_2,
        createdAt: '2026-02-01T01:00:00.000Z',
      });
      const middle = makeDecision({
        artifactId: ARTIFACT_ID_3,
        createdAt: '2026-02-01T02:00:00.000Z',
      });
      await repo.create(late);
      await repo.create(early);
      await repo.create(middle);

      const result = await repo.findBySessionId(SESSION_ID);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(3);
        expect(result.data[0].createdAt).toBe('2026-02-01T01:00:00.000Z');
        expect(result.data[1].createdAt).toBe('2026-02-01T02:00:00.000Z');
        expect(result.data[2].createdAt).toBe('2026-02-01T03:00:00.000Z');
      }
    });

    it('returns defensive copies', async () => {
      await repo.create(makePlan());
      const r1 = await repo.findBySessionId(SESSION_ID);
      const r2 = await repo.findBySessionId(SESSION_ID);
      expect(r1.ok && r2.ok).toBe(true);
      if (r1.ok && r2.ok) {
        expect(r1.data[0]).toEqual(r2.data[0]);
        expect(r1.data[0]).not.toBe(r2.data[0]);
      }
    });

    it('returns all matching artifacts regardless of artifact type', async () => {
      await repo.create(makePlan());
      await repo.create(makeCritique());
      await repo.create(makeDecision());
      const result = await repo.findBySessionId(SESSION_ID);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(3);
        const types = result.data.map((a: Artifact) => a.artifactType);
        expect(types).toContain('plan');
        expect(types).toContain('critique');
        expect(types).toContain('decision');
      }
    });
  });

  describe('exists', () => {
    it('returns false when artifact does not exist', async () => {
      const result = await repo.exists(ARTIFACT_ID, 1);
      expect(result).toBe(false);
    });

    it('returns true when artifact exists', async () => {
      await repo.create(makePlan());
      const result = await repo.exists(ARTIFACT_ID, 1);
      expect(result).toBe(true);
    });

    it('returns false for correct artifactId but wrong version', async () => {
      await repo.create(makePlan({ version: 1 }));
      const result = await repo.exists(ARTIFACT_ID, 2);
      expect(result).toBe(false);
    });

    it('returns true after create, before any findById', async () => {
      await repo.create(makePlan());
      const exists = await repo.exists(ARTIFACT_ID, 1);
      expect(exists).toBe(true);
    });
  });

  describe('identity immutability', () => {
    it('rejects second create with same artifactId and version', async () => {
      const plan = makePlan();
      const r1 = await repo.create(plan);
      const r2 = await repo.create(plan);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(false);
      if (!r2.ok) {
        expect(r2.error.code).toBe('CONFLICT');
      }
    });

    it('first artifact remains unchanged after CONFLICT rejection', async () => {
      const original = makePlan({ problemSummary: 'Original' });
      await repo.create(original);

      const duplicate = makePlan({ problemSummary: 'Attempted overwrite' });
      const rejectResult = await repo.create(duplicate);
      expect(rejectResult.ok).toBe(false);

      const retrieved = await repo.findById(ARTIFACT_ID, 1);
      expect(retrieved.ok).toBe(true);
      if (retrieved.ok) {
        expect((retrieved.data as PlanArtifactType).problemSummary).toBe('Original');
      }
    });

    it('allows same artifactId with different version numbers', async () => {
      const v1 = makePlan({ version: 1 });
      const v2 = makePlan({
        version: 2,
        supersedesVersion: 1,
        createdAt: '2026-02-01T01:00:00.000Z',
      });
      const r1 = await repo.create(v1);
      const r2 = await repo.create(v2);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
    });

    it('allows different artifactId with same version number', async () => {
      const a1 = makePlan({ artifactId: ARTIFACT_ID, version: 1 });
      const a2 = makePlan({ artifactId: ARTIFACT_ID_2, version: 1 });
      const r1 = await repo.create(a1);
      const r2 = await repo.create(a2);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
    });
  });

  describe('isolation', () => {
    it('separate repository instances do not share state', async () => {
      const otherDir = await mkdtemp(join(tmpdir(), 'file-artifact-repo-other-'));
      try {
        const other = new FileArtifactRepository(otherDir);
        await repo.create(makePlan());
        const result = await other.findById(ARTIFACT_ID, 1);
        expect(result.ok).toBe(false);
      } finally {
        await rm(otherDir, { recursive: true, force: true });
      }
    });
  });

  describe('findAllVersions', () => {
    it('returns empty array for unknown artifactId', async () => {
      const result = await repo.findAllVersions(ARTIFACT_ID);
      expect(result).toEqual([]);
    });

    it('returns single version', async () => {
      await repo.create(makePlan({ version: 1 }));
      const result = await repo.findAllVersions(ARTIFACT_ID);
      expect(result).toHaveLength(1);
      expect(result[0].version).toBe(1);
    });

    it('returns multiple versions sorted by version ascending', async () => {
      const v2 = makePlan({
        version: 2,
        supersedesVersion: 1,
        createdAt: '2026-02-01T01:00:00.000Z',
      });
      const v1 = makePlan({ version: 1 });
      await repo.create(v2);
      await repo.create(v1);

      const result = await repo.findAllVersions(ARTIFACT_ID);
      expect(result).toHaveLength(2);
      expect(result[0].version).toBe(1);
      expect(result[1].version).toBe(2);
    });

    it('does not return artifacts with different artifactId', async () => {
      await repo.create(makePlan({ artifactId: ARTIFACT_ID, version: 1 }));
      await repo.create(makePlan({ artifactId: ARTIFACT_ID_2, version: 1 }));

      const result = await repo.findAllVersions(ARTIFACT_ID);
      expect(result).toHaveLength(1);
      expect(result[0].artifactId).toBe(ARTIFACT_ID);
    });

    it('returns defensive copies', async () => {
      await repo.create(makePlan({ version: 1 }));
      const r1 = await repo.findAllVersions(ARTIFACT_ID);
      const r2 = await repo.findAllVersions(ARTIFACT_ID);
      expect(r1[0]).toEqual(r2[0]);
      expect(r1[0]).not.toBe(r2[0]);
    });
  });

  describe('file-specific: .tmp file exclusion', () => {
    it('findBySessionId ignores .tmp files', async () => {
      await repo.create(makePlan());
      // Write a .tmp file that would match if not filtered
      const artifactsDir = join(tmpDir, 'artifacts');
      await writeFile(
        join(artifactsDir, `${ARTIFACT_ID_2}_v1.json.tmp`),
        JSON.stringify(makeCritique()),
        'utf-8',
      );
      const result = await repo.findBySessionId(SESSION_ID);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(1);
      }
    });

    it('findAllVersions ignores .tmp files', async () => {
      await repo.create(makePlan({ version: 1 }));
      const artifactsDir = join(tmpDir, 'artifacts');
      await writeFile(
        join(artifactsDir, `${ARTIFACT_ID}_v2.json.tmp`),
        JSON.stringify(makePlan({ version: 2, supersedesVersion: 1 })),
        'utf-8',
      );
      const result = await repo.findAllVersions(ARTIFACT_ID);
      expect(result).toHaveLength(1);
    });
  });

  describe('INFRA-ERR: non-ENOENT error propagation', () => {
    it('INFRA-ERR-A1: findById throws when file is a directory (EISDIR)', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      const filePath = join(artifactsDir, `${ARTIFACT_ID}_v1.json`);
      await mkdir(filePath);

      await expect(repo.findById(ARTIFACT_ID, 1)).rejects.toThrow();
    });

    it('INFRA-ERR-A2: create throws on write failure (not caught as CONFLICT)', async () => {
      // Trigger ensureDir, then replace artifactsDir with a file
      await repo.findById(ARTIFACT_ID, 1);
      const artifactsDir = join(tmpDir, 'artifacts');
      await rm(artifactsDir, { recursive: true, force: true });
      await writeFile(artifactsDir, 'not a directory', 'utf-8');

      await expect(repo.create(makePlan())).rejects.toThrow();
    });

    it('INFRA-ERR-A3: exists throws when file is a directory (EISDIR)', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      // access() on a directory succeeds, so exists() returns true rather than throwing.
      // Use a different infra error: replace artifactsDir with a file to cause ENOTDIR.
      await repo.exists(ARTIFACT_ID, 1); // trigger ensureDir
      await rm(artifactsDir, { recursive: true, force: true });
      await writeFile(artifactsDir, 'not a directory', 'utf-8');

      await expect(repo.exists(ARTIFACT_ID, 1)).rejects.toThrow();
    });

    it('INFRA-ERR-A4: findById throws on corrupt JSON', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      const filePath = join(artifactsDir, `${ARTIFACT_ID}_v1.json`);
      await writeFile(filePath, 'not valid json', 'utf-8');

      await expect(repo.findById(ARTIFACT_ID, 1)).rejects.toThrow();
    });

    it('findBySessionId throws on corrupt JSON in scan', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      await writeFile(
        join(artifactsDir, `${ARTIFACT_ID}_v1.json`),
        'corrupt data',
        'utf-8',
      );

      await expect(repo.findBySessionId(SESSION_ID)).rejects.toThrow();
    });

    it('findAllVersions throws on corrupt JSON in scan', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      await writeFile(
        join(artifactsDir, `${ARTIFACT_ID}_v1.json`),
        'corrupt data',
        'utf-8',
      );

      await expect(repo.findAllVersions(ARTIFACT_ID)).rejects.toThrow();
    });
  });

  describe('CORRUPT-SHAPE: JSON shape validation', () => {
    it('CORRUPT-SHAPE-A1: findById throws on JSON missing artifactId key', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      const filePath = join(artifactsDir, `${ARTIFACT_ID}_v1.json`);
      await writeFile(filePath, JSON.stringify({ version: 1, artifactType: 'plan' }), 'utf-8');

      await expect(repo.findById(ARTIFACT_ID, 1)).rejects.toThrow(/Repository corruption/);
    });

    it('CORRUPT-SHAPE-A2: findById throws on empty JSON object', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      const filePath = join(artifactsDir, `${ARTIFACT_ID}_v1.json`);
      await writeFile(filePath, JSON.stringify({}), 'utf-8');

      await expect(repo.findById(ARTIFACT_ID, 1)).rejects.toThrow(/Repository corruption/);
    });

    it('findBySessionId throws on file with missing required keys', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      await writeFile(
        join(artifactsDir, `${ARTIFACT_ID}_v1.json`),
        JSON.stringify({ foo: 'bar' }),
        'utf-8',
      );

      await expect(repo.findBySessionId(SESSION_ID)).rejects.toThrow(/Repository corruption/);
    });

    it('findAllVersions throws on file with missing required keys', async () => {
      const artifactsDir = join(tmpDir, 'artifacts');
      await mkdir(artifactsDir, { recursive: true });
      await writeFile(
        join(artifactsDir, `${ARTIFACT_ID}_v1.json`),
        JSON.stringify({ foo: 'bar' }),
        'utf-8',
      );

      await expect(repo.findAllVersions(ARTIFACT_ID)).rejects.toThrow(/Repository corruption/);
    });
  });

  describe('CONCURRENT-CREATE: exclusive create semantics', () => {
    it('CONCURRENT-CREATE-A1: two concurrent creates for same artifactId+version — one succeeds, one returns CONFLICT', async () => {
      const plan = makePlan();

      const [r1, r2] = await Promise.all([
        repo.create(plan),
        repo.create(plan),
      ]);

      const results = [r1, r2];
      const successes = results.filter(r => r.ok);
      const conflicts = results.filter(r => !r.ok);

      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(1);
      if (!conflicts[0].ok) {
        expect(conflicts[0].error.code).toBe('CONFLICT');
      }
    });
  });
});
