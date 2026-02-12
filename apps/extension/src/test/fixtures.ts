/**
 * Fixture helpers for protocol types.
 * Creates valid Session and Artifact instances for testing.
 */

import type {
  Session,
  Artifact,
  Plan,
  Critique,
  Decision,
  Patch,
  ArtifactReference,
  ArtifactId,
  SessionId
} from '@ai-collab/protocol';

/**
 * Create a valid Session fixture.
 *
 * @param overrides - Optional property overrides
 * @returns Session object matching protocol schema
 */
export function createSessionFixture(
  overrides?: Partial<Session>
): Session {
  return {
    sessionId: 'session-test-001' as SessionId,
    state: 'open',
    createdAt: '2026-02-11T12:00:00.000Z',
    metadata: {},
    ...overrides
  };
}

/**
 * Create a valid Plan artifact fixture.
 *
 * @param overrides - Optional property overrides
 * @returns Plan artifact matching protocol schema
 */
export function createPlanFixture(
  overrides?: Partial<Plan>
): Plan {
  return {
    artifactId: 'artifact-plan-001' as ArtifactId,
    artifactType: 'plan',
    sessionId: 'session-test-001' as SessionId,
    version: 1,
    createdAt: '2026-02-11T12:00:00.000Z',
    content: {
      goal: 'Test goal',
      context: 'Test context',
      constraints: ['Test constraint'],
      hypothesis: {
        approach: 'Test approach',
        reasoning: 'Test reasoning'
      }
    },
    ...overrides
  };
}

/**
 * Create a valid Critique artifact fixture.
 *
 * @param overrides - Optional property overrides
 * @returns Critique artifact matching protocol schema
 */
export function createCritiqueFixture(
  overrides?: Partial<Critique>
): Critique {
  const targetArtifact: ArtifactReference = {
    artifactId: 'artifact-plan-001' as ArtifactId,
    version: 1
  };

  return {
    artifactId: 'artifact-critique-001' as ArtifactId,
    artifactType: 'critique',
    sessionId: 'session-test-001' as SessionId,
    version: 1,
    createdAt: '2026-02-11T12:00:00.000Z',
    content: {
      targetArtifact,
      findings: [
        {
          category: 'logical_consistency',
          severity: 'major',
          description: 'Test finding',
          evidence: 'Test evidence'
        }
      ]
    },
    ...overrides
  };
}

/**
 * Create a valid Decision artifact fixture.
 *
 * @param overrides - Optional property overrides
 * @returns Decision artifact matching protocol schema
 */
export function createDecisionFixture(
  overrides?: Partial<Decision>
): Decision {
  const consideredArtifacts: ArtifactReference[] = [
    { artifactId: 'artifact-plan-001' as ArtifactId, version: 1 },
    { artifactId: 'artifact-critique-001' as ArtifactId, version: 1 }
  ];

  return {
    artifactId: 'artifact-decision-001' as ArtifactId,
    artifactType: 'decision',
    sessionId: 'session-test-001' as SessionId,
    version: 1,
    createdAt: '2026-02-11T12:00:00.000Z',
    content: {
      decision: 'Proceed with plan',
      rationale: 'Test rationale',
      consideredArtifacts,
      closeSession: false
    },
    ...overrides
  };
}

/**
 * Create a valid Patch artifact fixture.
 *
 * @param overrides - Optional property overrides
 * @returns Patch artifact matching protocol schema
 */
export function createPatchFixture(
  overrides?: Partial<Patch>
): Patch {
  return {
    artifactId: 'artifact-patch-001' as ArtifactId,
    artifactType: 'patch',
    sessionId: 'session-test-001' as SessionId,
    version: 1,
    createdAt: '2026-02-11T12:00:00.000Z',
    content: {
      description: 'Test patch',
      hunks: [
        {
          filePath: 'test.ts',
          diff: '@@ -1,1 +1,1 @@\n-old line\n+new line'
        }
      ]
    },
    ...overrides
  };
}

/**
 * Create a generic Artifact fixture (discriminated union type).
 *
 * @param type - Artifact type to create
 * @param overrides - Optional property overrides
 * @returns Artifact matching protocol schema
 */
export function createArtifactFixture(
  type: 'plan' | 'critique' | 'decision' | 'patch' = 'plan',
  overrides?: Partial<Artifact>
): Artifact {
  switch (type) {
    case 'plan':
      return createPlanFixture(overrides as Partial<Plan>);
    case 'critique':
      return createCritiqueFixture(overrides as Partial<Critique>);
    case 'decision':
      return createDecisionFixture(overrides as Partial<Decision>);
    case 'patch':
      return createPatchFixture(overrides as Partial<Patch>);
  }
}
