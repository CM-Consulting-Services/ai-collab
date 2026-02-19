import type { Artifact } from '@ai-collab/protocol';

export const sessionId = '550e8400-e29b-41d4-a716-446655440000' as const;
export const otherSessionId = '550e8400-e29b-41d4-a716-446655440001' as const;

export const validPlan: Artifact = {
  artifactType: 'plan',
  artifactId: '550e8400-e29b-41d4-a716-446655440010',
  version: 1,
  sessionId,
  createdAt: '2026-02-10T12:00:00Z',
  model: { vendor: 'anthropic', name: 'claude-sonnet-4.5', version: '20250929' },
  tags: [],
  problemSummary: 'Test problem summary',
  assumptions: ['Assumption 1'],
  unknowns: ['Unknown 1'],
  hypotheses: [
    {
      id: 'h1',
      statement: 'Test hypothesis',
      falsification: {
        test: 'Test method',
        expectedIfTrue: 'Expected true',
        expectedIfFalse: 'Expected false'
      }
    }
  ],
  steps: []
};

export const validCritique: Artifact = {
  artifactType: 'critique',
  artifactId: '550e8400-e29b-41d4-a716-446655440011',
  version: 1,
  sessionId,
  createdAt: '2026-02-10T12:01:00Z',
  model: { vendor: 'anthropic', name: 'claude-sonnet-4.5', version: '20250929' },
  tags: [],
  target: { artifactId: validPlan.artifactId, version: validPlan.version },
  summary: 'Test critique',
  findings: [
    {
      id: 'f1',
      category: 'gap',
      statement: 'Test finding',
      severity: 'medium'
    }
  ]
};

export const validDecision: Artifact = {
  artifactType: 'decision',
  artifactId: '550e8400-e29b-41d4-a716-446655440012',
  version: 1,
  sessionId,
  createdAt: '2026-02-10T12:02:00Z',
  model: { vendor: 'anthropic', name: 'claude-sonnet-4.5', version: '20250929' },
  tags: [],
  considered: [
    { artifactId: validPlan.artifactId, version: validPlan.version },
    { artifactId: validCritique.artifactId, version: validCritique.version }
  ],
  decision: 'proceed',
  rationale: 'Test rationale',
  closesSession: false
};

export const validPatch: Artifact = {
  artifactType: 'patch',
  artifactId: '550e8400-e29b-41d4-a716-446655440013',
  version: 1,
  sessionId,
  createdAt: '2026-02-10T12:03:00Z',
  model: { vendor: 'anthropic', name: 'claude-sonnet-4.5', version: '20250929' },
  tags: [],
  appliesTo: { artifactId: validDecision.artifactId, version: validDecision.version },
  targetFiles: [
    {
      path: 'test.ts',
      hunks: [
        {
          oldRange: { start: 1, count: 1 },
          newRange: { start: 1, count: 1 },
          oldContent: 'old',
          newContent: 'new'
        }
      ]
    }
  ],
  summary: 'Test patch'
};
