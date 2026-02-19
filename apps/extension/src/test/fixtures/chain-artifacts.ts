import type {
  Artifact,
  PlanArtifactType,
  CritiqueArtifactType,
  DecisionArtifactType,
  PatchArtifactType
} from '@ai-collab/protocol';

/**
 * Test fixtures for chain navigation.
 * Fixed UUIDs and versions enable deterministic tests.
 *
 * Reference graph:
 * - Linear chain: planA (terminal) ← critiqueB → planA
 *                                  ← decisionC → critiqueB
 *                                  ← patchD → decisionC
 *
 * Chain semantics (getNextRef direction — toward the "considered" artifact):
 * - patchD.appliesTo → decisionC
 * - decisionC.considered → critiqueB
 * - critiqueB.target → planA
 * - planA → null (terminal)
 *
 * - Circular chain: decisionE.considered → critiqueF
 *                   critiqueF.target → decisionE (cycle)
 *
 * - Multi-ref decision: decisionG.considered = [critiqueB v1, critiqueF v2, planA v1]
 *   Canonical rule: navigate to highest-version → critiqueF v2
 */

export const planA: PlanArtifactType = {
  artifactId: '00000000-0000-0000-0000-000000000001',
  artifactType: 'plan',
  sessionId: 'session-001',
  version: 1,
  createdAt: '2026-02-16T00:00:00.000Z',
  model: { vendor: 'anthropic', name: 'claude-3-opus' },
  tags: [],
  problemSummary: 'Test plan for chain navigation',
  assumptions: [],
  unknowns: [],
  hypotheses: [
    {
      id: 'h1',
      statement: 'Chain navigation works',
      falsification: {
        test: 'Run tests',
        expectedIfTrue: 'Tests pass',
        expectedIfFalse: 'Tests fail'
      }
    }
  ],
  steps: []
};

export const critiqueB: CritiqueArtifactType = {
  artifactId: '00000000-0000-0000-0000-000000000002',
  artifactType: 'critique',
  sessionId: 'session-001',
  version: 1,
  createdAt: '2026-02-16T00:01:00.000Z',
  model: { vendor: 'anthropic', name: 'claude-3-opus' },
  tags: [],
  target: { artifactId: planA.artifactId, version: 1 },
  summary: 'Critique of plan A',
  findings: [
    {
      id: 'f1',
      category: 'gap',
      statement: 'Missing test coverage',
      severity: 'medium'
    }
  ]
};

export const decisionC: DecisionArtifactType = {
  artifactId: '00000000-0000-0000-0000-000000000003',
  artifactType: 'decision',
  sessionId: 'session-001',
  version: 1,
  createdAt: '2026-02-16T00:02:00.000Z',
  model: { vendor: 'anthropic', name: 'claude-3-opus' },
  tags: [],
  decision: 'Accept critique recommendations',
  rationale: 'Findings are valid',
  considered: [{ artifactId: critiqueB.artifactId, version: 1 }],
  closesSession: false
};

export const patchD: PatchArtifactType = {
  artifactId: '00000000-0000-0000-0000-000000000004',
  artifactType: 'patch',
  sessionId: 'session-001',
  version: 1,
  createdAt: '2026-02-16T00:03:00.000Z',
  model: { vendor: 'anthropic', name: 'claude-3-opus' },
  tags: [],
  appliesTo: { artifactId: decisionC.artifactId, version: 1 },
  summary: 'Implement decision C',
  targetFiles: [
    {
      path: 'test.ts',
      hunks: [
        {
          oldRange: { start: 1, count: 0 },
          newRange: { start: 1, count: 1 },
          oldContent: '',
          newContent: 'export const test = true;'
        }
      ]
    }
  ]
};

// Circular reference fixtures
export const decisionE: DecisionArtifactType = {
  artifactId: '00000000-0000-0000-0000-000000000005',
  artifactType: 'decision',
  sessionId: 'session-002',
  version: 1,
  createdAt: '2026-02-16T00:04:00.000Z',
  model: { vendor: 'anthropic', name: 'claude-3-opus' },
  tags: [],
  decision: 'Circular decision E',
  rationale: 'References F which references back to E',
  considered: [{ artifactId: '00000000-0000-0000-0000-000000000006', version: 2 }],
  closesSession: false
};

export const critiqueF: CritiqueArtifactType = {
  artifactId: '00000000-0000-0000-0000-000000000006',
  artifactType: 'critique',
  sessionId: 'session-002',
  // version >= 2 requires supersedesVersion (see artifact-base.ts superRefine)
  version: 2,
  supersedesVersion: 1,
  createdAt: '2026-02-16T00:05:00.000Z',
  model: { vendor: 'anthropic', name: 'claude-3-opus' },
  tags: [],
  target: { artifactId: decisionE.artifactId, version: 1 },
  summary: 'Critique F creates cycle',
  findings: [
    {
      id: 'f2',
      category: 'logic',
      statement: 'Circular reference detected',
      severity: 'high'
    }
  ]
};

// Multi-ref decision fixture
// decisionG.considered = [critiqueB v1, critiqueF v2, planA v1]
// Canonical rule: highest-version → critiqueF v2
export const decisionG: DecisionArtifactType = {
  artifactId: '00000000-0000-0000-0000-000000000007',
  artifactType: 'decision',
  sessionId: 'session-001',
  version: 1,
  createdAt: '2026-02-16T00:06:00.000Z',
  model: { vendor: 'anthropic', name: 'claude-3-opus' },
  tags: [],
  decision: 'Multi-ref decision',
  rationale: 'Considered multiple artifacts',
  considered: [
    { artifactId: critiqueB.artifactId, version: 1 },
    { artifactId: critiqueF.artifactId, version: 2 },
    { artifactId: planA.artifactId, version: 1 }
  ],
  closesSession: false
};

/**
 * Linear chain: planA ← critiqueB ← decisionC ← patchD
 * getNextRef traversal from patchD:
 * - patchD.getNextRef() → decisionC ref
 * - decisionC.getNextRef() → critiqueB ref
 * - critiqueB.getNextRef() → planA ref
 * - planA.getNextRef() → null (terminal)
 */
export const linearChain: Artifact[] = [planA, critiqueB, decisionC, patchD];

/**
 * Circular chain: decisionE ↔ critiqueF
 * Traversal from decisionE via resolveForwardChain() halts on detected cycle.
 */
export const circularChain: Artifact[] = [decisionE, critiqueF];
