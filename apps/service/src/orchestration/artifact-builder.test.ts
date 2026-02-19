// apps/service/src/orchestration/artifact-builder.test.ts

import { describe, it, expect } from 'vitest';
import type { Artifact, Uuid, IsoDateTime, ModelRef } from '@ai-collab/protocol';
import { constructArtifact, validateArtifact, finalizeArtifact } from './artifact-builder.js';
import type { ParsedModelResponse, ArtifactContext, ArtifactBuilderDeps } from './types.js';

// Test fixtures
const testSessionId: Uuid = '550e8400-e29b-41d4-a716-446655440000' as Uuid;
const testTimestamp: IsoDateTime = '2024-01-01T00:00:00Z' as IsoDateTime;
const testModel: ModelRef = {
  vendor: 'anthropic',
  name: 'claude-3-5-sonnet-20241022',
};

// Deterministic dependencies for testing
const testDeps: ArtifactBuilderDeps = {
  generateId: (() => {
    let counter = 0;
    return () => `artifact-${counter++}` as Uuid;
  })(),
  now: () => testTimestamp,
};

describe('constructArtifact', () => {
  // CONST-T-1: Plan artifact constructed with server-generated fields
  it('CONST-T-1: constructs Plan artifact with server-generated fields', () => {
    const parsed: ParsedModelResponse = {
      artifactType: 'plan',
      payload: {
        problemSummary: 'Test problem',
        hypotheses: [{
          id: 'h1',
          statement: 'Test hypothesis',
          falsification: {
            test: 'Test condition',
            expectedIfTrue: 'Result A',
            expectedIfFalse: 'Result B',
          },
        }],
      },
    };

    const context: ArtifactContext = {
      sessionId: testSessionId,
      artifactType: 'plan',
      model: testModel,
    };

    const result = constructArtifact(parsed, context, testDeps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifactId).toBeDefined();
      expect(result.data.sessionId).toBe(testSessionId);
      expect(result.data.createdAt).toBe(testTimestamp);
      expect(result.data.artifactType).toBe('plan');
      expect(result.data.model).toEqual(testModel);
      expect(result.data.version).toBe(1);
      expect((result.data as any).problemSummary).toBe('Test problem');
      expect((result.data as any).hypotheses).toHaveLength(1);
    }
  });

  // CONST-T-2: Critique artifact constructed with server-generated fields
  it('CONST-T-2: constructs Critique artifact with server-generated fields', () => {
    const priorPlan: Artifact = {
      artifactId: 'plan-123' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      problemSummary: 'Test problem',
      hypotheses: [{
        id: 'h1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test condition',
          expectedIfTrue: 'Result A',
          expectedIfFalse: 'Result B',
        },
      }],
      assumptions: [],
      unknowns: [],
      steps: [],
      tags: [],
    } as Artifact;

    const parsed: ParsedModelResponse = {
      artifactType: 'critique',
      payload: {
        summary: 'Good approach but missing edge case',
        findings: [{
          id: 'f1',
          category: 'gap',
          statement: 'Missing edge case',
          severity: 'medium',
        }],
      },
    };

    const context: ArtifactContext = {
      sessionId: testSessionId,
      artifactType: 'critique',
      model: testModel,
      priorArtifacts: [priorPlan],
    };

    const result = constructArtifact(parsed, context, testDeps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifactId).toBeDefined();
      expect(result.data.sessionId).toBe(testSessionId);
      expect(result.data.createdAt).toBe(testTimestamp);
      expect(result.data.artifactType).toBe('critique');
      expect(result.data.model).toEqual(testModel);
      expect(result.data.version).toBe(1);
    }
  });

  // CONST-T-3: Critique wires target reference from prior Plan
  it('CONST-T-3: wires target reference for Critique', () => {
    const priorPlan: Artifact = {
      artifactId: 'plan-456' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 2,
      problemSummary: 'Test problem',
      hypotheses: [{
        id: 'h1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test condition',
          expectedIfTrue: 'Result A',
          expectedIfFalse: 'Result B',
        },
      }],
      assumptions: [],
      unknowns: [],
      steps: [],
      tags: [],
    } as Artifact;

    const parsed: ParsedModelResponse = {
      artifactType: 'critique',
      payload: {
        summary: 'Good approach',
        findings: [{
          id: 'f1',
          category: 'gap',
          statement: 'Test finding',
        }],
      },
    };

    const context: ArtifactContext = {
      sessionId: testSessionId,
      artifactType: 'critique',
      model: testModel,
      priorArtifacts: [priorPlan],
    };

    const result = constructArtifact(parsed, context, testDeps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      const critique = result.data as any;
      expect(critique.target).toEqual({
        artifactId: 'plan-456',
        version: 2,
      });
    }
  });

  // CONST-T-4: Decision wires considered references from prior artifacts
  it('CONST-T-4: wires considered references for Decision', () => {
    const priorPlan: Artifact = {
      artifactId: 'plan-789' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      problemSummary: 'Test problem',
      hypotheses: [{
        id: 'h1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test condition',
          expectedIfTrue: 'Result A',
          expectedIfFalse: 'Result B',
        },
      }],
      assumptions: [],
      unknowns: [],
      steps: [],
      tags: [],
    } as Artifact;

    const priorCritique: Artifact = {
      artifactId: 'critique-abc' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'critique',
      model: testModel,
      version: 1,
      target: { artifactId: 'plan-789' as Uuid, version: 1 },
      summary: 'Test critique',
      findings: [{
        id: 'f1',
        category: 'gap',
        statement: 'Test finding',
        severity: 'medium',
      }],
      tags: [],
    } as Artifact;

    const parsed: ParsedModelResponse = {
      artifactType: 'decision',
      payload: {
        decision: 'approved',
        rationale: 'Looks good',
      },
    };

    const context: ArtifactContext = {
      sessionId: testSessionId,
      artifactType: 'decision',
      model: testModel,
      priorArtifacts: [priorPlan, priorCritique],
    };

    const result = constructArtifact(parsed, context, testDeps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      const decision = result.data as any;
      expect(decision.considered).toHaveLength(2);
      expect(decision.considered).toContainEqual({
        artifactId: 'plan-789',
        version: 1,
      });
      expect(decision.considered).toContainEqual({
        artifactId: 'critique-abc',
        version: 1,
      });
    }
  });

  // CONST-T-5: Patch wires appliesTo reference from prior Decision
  it('CONST-T-5: wires appliesTo reference for Patch', () => {
    const priorDecision: Artifact = {
      artifactId: 'decision-def' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'decision',
      model: testModel,
      version: 1,
      decision: 'approved',
      rationale: 'Test rationale',
      considered: [],
      closesSession: false,
      tags: [],
    } as Artifact;

    const parsed: ParsedModelResponse = {
      artifactType: 'patch',
      payload: {
        files: [],
        description: 'Test patch',
      },
    };

    const context: ArtifactContext = {
      sessionId: testSessionId,
      artifactType: 'patch',
      model: testModel,
      priorArtifacts: [priorDecision],
    };

    const result = constructArtifact(parsed, context, testDeps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      const patch = result.data as any;
      expect(patch.appliesTo).toEqual({
        artifactId: 'decision-def',
        version: 1,
      });
    }
  });

  // CONST-T-6: All artifact types handled exhaustively
  it('CONST-T-6: handles all artifact types', () => {
    const artifactTypes: Array<'plan' | 'critique' | 'decision' | 'patch'> = [
      'plan',
      'critique',
      'decision',
      'patch',
    ];

    // Create minimal valid contexts for each type
    const priorPlan: Artifact = {
      artifactId: 'plan-test' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      problemSummary: 'Test',
      hypotheses: [{
        id: 'h1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test condition',
          expectedIfTrue: 'Result A',
          expectedIfFalse: 'Result B',
        },
      }],
      assumptions: [],
      unknowns: [],
      steps: [],
      tags: [],
    } as Artifact;

    const priorCritique: Artifact = {
      artifactId: 'critique-test' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'critique',
      model: testModel,
      version: 1,
      target: { artifactId: 'plan-test' as Uuid, version: 1 },
      summary: 'Test critique',
      findings: [{
        id: 'f1',
        category: 'gap',
        statement: 'Test finding',
        severity: 'medium',
      }],
      tags: [],
    } as Artifact;

    const priorDecision: Artifact = {
      artifactId: 'decision-test' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'decision',
      model: testModel,
      version: 1,
      decision: 'approved',
      rationale: 'Test',
      considered: [],
      closesSession: false,
      tags: [],
    } as Artifact;

    const contexts: Record<string, ArtifactContext> = {
      plan: {
        sessionId: testSessionId,
        artifactType: 'plan',
        model: testModel,
      },
      critique: {
        sessionId: testSessionId,
        artifactType: 'critique',
        model: testModel,
        priorArtifacts: [priorPlan],
      },
      decision: {
        sessionId: testSessionId,
        artifactType: 'decision',
        model: testModel,
        priorArtifacts: [priorPlan, priorCritique],
      },
      patch: {
        sessionId: testSessionId,
        artifactType: 'patch',
        model: testModel,
        priorArtifacts: [priorDecision],
      },
    };

    // Verify all types can be constructed
    for (const type of artifactTypes) {
      const parsed: ParsedModelResponse = {
        artifactType: type,
        payload: {},
      };

      const result = constructArtifact(parsed, contexts[type], testDeps);

      // All types should construct (though may fail validation later)
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.artifactType).toBe(type);
      }
    }
  });

  // CONST-T-7: Critique without prior Plan returns error Result
  it('CONST-T-7: returns error when Critique missing prior Plan', () => {
    const parsed: ParsedModelResponse = {
      artifactType: 'critique',
      payload: {
        summary: 'Test summary',
        findings: [{
          id: 'f1',
          category: 'gap',
          statement: 'Test finding',
        }],
      },
    };

    const context: ArtifactContext = {
      sessionId: testSessionId,
      artifactType: 'critique',
      model: testModel,
      // No priorArtifacts
    };

    const result = constructArtifact(parsed, context, testDeps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Critique requires prior Plan');
    }
  });

  // CONST-T-8: Patch without prior Decision returns error Result
  it('CONST-T-8: returns error when Patch missing prior Decision', () => {
    const parsed: ParsedModelResponse = {
      artifactType: 'patch',
      payload: {
        files: [],
        description: 'Test patch',
      },
    };

    const context: ArtifactContext = {
      sessionId: testSessionId,
      artifactType: 'patch',
      model: testModel,
      // No priorArtifacts
    };

    const result = constructArtifact(parsed, context, testDeps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Patch requires prior Decision');
    }
  });

  it('CONST-T-8: returns error when Decision has no prior artifacts', () => {
    const parsed: ParsedModelResponse = {
      artifactType: 'decision',
      payload: {
        decision: 'approved',
        rationale: 'Test',
      },
    };

    const context: ArtifactContext = {
      sessionId: testSessionId,
      artifactType: 'decision',
      model: testModel,
      // No priorArtifacts
    };

    const result = constructArtifact(parsed, context, testDeps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Decision requires prior Plan and/or Critique');
    }
  });
});

describe('validateArtifact', () => {
  // VAL-T-1: Valid artifact passes validation
  it('VAL-T-1: accepts valid Plan artifact', () => {
    const artifact: Artifact = {
      artifactId: '550e8400-e29b-41d4-a716-446655440001' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      problemSummary: 'Valid problem summary',
      hypotheses: [
        {
          id: 'h1',
          statement: 'Hypothesis 1',
          falsification: {
            test: 'Test condition',
            expectedIfTrue: 'Result A',
            expectedIfFalse: 'Result B',
          },
        },
      ],
      assumptions: [],
      unknowns: [],
      steps: [],
      tags: [],
    } as Artifact;

    const result = validateArtifact(artifact);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual(artifact);
    }
  });

  it('VAL-T-1: accepts valid Critique artifact', () => {
    const artifact: Artifact = {
      artifactId: '550e8400-e29b-41d4-a716-446655440002' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'critique',
      model: testModel,
      version: 1,
      target: { artifactId: '550e8400-e29b-41d4-a716-446655440123' as Uuid, version: 1 },
      summary: 'Good design but missing tests',
      findings: [
        {
          id: 'f1',
          category: 'gap',
          statement: 'Missing tests',
          recommendation: 'Add unit tests',
          severity: 'high' as const,
        },
      ],
      tags: [],
    } as Artifact;

    const result = validateArtifact(artifact);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual(artifact);
    }
  });

  // VAL-T-2: Invalid artifact rejected with field path
  it('VAL-T-2: rejects Plan with missing required field', () => {
    const artifact = {
      artifactId: 'plan-invalid' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      // Missing problemSummary
      hypotheses: [{
        id: 'h1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test condition',
          expectedIfTrue: 'Result A',
          expectedIfFalse: 'Result B',
        },
      }],
      tags: [],
    } as any as Artifact;

    const result = validateArtifact(artifact);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain('validation failed');
      expect(result.error.fieldErrors).toBeDefined();
      // Check that problemSummary error is present
      const fieldPaths = Object.keys(result.error.fieldErrors);
      expect(fieldPaths.some(path => path.includes('problemSummary'))).toBe(true);
    }
  });

  // VAL-T-3: Invalid nested field rejected with full path
  it('VAL-T-3: rejects Plan with invalid nested field', () => {
    const artifact = {
      artifactId: 'plan-invalid-nested' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      problemSummary: 'Test problem',
      hypotheses: [
        {
          id: 'h1',
          // Missing statement field
          falsification: {
            test: 'Test condition',
            expectedIfTrue: 'Result A',
            expectedIfFalse: 'Result B',
          },
        },
      ],
      tags: [],
    } as any as Artifact;

    const result = validateArtifact(artifact);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain('validation failed');
      expect(result.error.fieldErrors).toBeDefined();
      // Check that nested hypothesis error is present
      const fieldPaths = Object.keys(result.error.fieldErrors);
      expect(fieldPaths.some(path => path.includes('hypotheses'))).toBe(true);
    }
  });

  it('VAL-T-3: rejects Critique with invalid confidence value', () => {
    const artifact = {
      artifactId: 'critique-invalid' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'critique',
      model: testModel,
      version: 1,
      target: { artifactId: 'plan-123' as Uuid, version: 1 },
      summary: 'Good',
      findings: [
        {
          id: 'f1',
          category: 'testing' as any, // Invalid category value
          statement: 'Add tests',
          severity: 'invalid' as any, // Invalid severity value
        },
      ],
      tags: [],
    } as any as Artifact;

    const result = validateArtifact(artifact);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.fieldErrors).toBeDefined();
      const fieldPaths = Object.keys(result.error.fieldErrors);
      expect(fieldPaths.some(path => path.includes('findings'))).toBe(true);
    }
  });

  // VAL-T-4: Multiple validation errors captured with distinct paths
  it('VAL-T-4: captures multiple validation errors', () => {
    const artifact = {
      artifactId: 'plan-multi-error' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      // Missing problemSummary
      hypotheses: [
        {
          id: 'h1',
          // Missing statement
          falsification: {
            test: 'Test condition',
            expectedIfTrue: 'Result A',
            expectedIfFalse: 'Result B',
          },
        },
      ],
      tags: [],
    } as any as Artifact;

    const result = validateArtifact(artifact);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fieldPaths = Object.keys(result.error.fieldErrors);
      // Should have multiple errors
      expect(fieldPaths.length).toBeGreaterThan(1);
      // Errors should have distinct paths
      const uniquePaths = new Set(fieldPaths);
      expect(uniquePaths.size).toBe(fieldPaths.length);
    }
  });
});

describe('finalizeArtifact', () => {
  // FINAL-T-1: Top-level artifact frozen after finalization
  it('FINAL-T-1: freezes top-level artifact', () => {
    const artifact: Artifact = {
      artifactId: 'plan-freeze' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      problemSummary: 'Test problem',
      hypotheses: [{
        id: 'h1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test condition',
          expectedIfTrue: 'Result A',
          expectedIfFalse: 'Result B',
        },
      }],
      assumptions: [],
      unknowns: [],
      steps: [],
      tags: [],
    } as Artifact;

    const frozen = finalizeArtifact(artifact);

    expect(Object.isFrozen(frozen)).toBe(true);
  });

  // FINAL-T-2: Nested objects frozen after finalization
  it('FINAL-T-2: freezes nested objects and arrays', () => {
    const artifact: Artifact = {
      artifactId: 'plan-freeze-nested' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      problemSummary: 'Test problem',
      hypotheses: [
        {
          id: 'h1',
          statement: 'Hypothesis 1',
          falsification: {
            test: 'Test condition',
            expectedIfTrue: 'Result A',
            expectedIfFalse: 'Result B',
          },
        },
      ],
      assumptions: [],
      unknowns: [],
      steps: [],
      tags: [],
    } as Artifact;

    const frozen = finalizeArtifact(artifact);

    expect(Object.isFrozen(frozen)).toBe(true);
    expect(Object.isFrozen((frozen as any).hypotheses)).toBe(true);
    expect(Object.isFrozen((frozen as any).hypotheses[0])).toBe(true);
    expect(Object.isFrozen((frozen as any).model)).toBe(true);
  });

  // FINAL-T-3: Mutation attempts fail on frozen artifact
  it('FINAL-T-3: prevents mutations on frozen artifact', () => {
    const artifact: Artifact = {
      artifactId: 'plan-mutate' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'plan',
      model: testModel,
      version: 1,
      problemSummary: 'Test problem',
      hypotheses: [{
        id: 'h1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test condition',
          expectedIfTrue: 'Result A',
          expectedIfFalse: 'Result B',
        },
      }],
      assumptions: [],
      unknowns: [],
      steps: [],
      tags: [],
    } as Artifact;

    const frozen = finalizeArtifact(artifact);

    // Attempt to mutate top-level field (should throw in strict mode)
    expect(() => {
      (frozen as any).version = 2;
    }).toThrow();

    // Verify mutation didn't happen
    expect(frozen.version).toBe(1);

    // Attempt to mutate nested array (should fail silently)
    expect(() => {
      (frozen as any).hypotheses.push({
        id: 'h2',
        statement: 'New',
        falsification: {
          test: 'Test',
          expectedIfTrue: 'A',
          expectedIfFalse: 'B',
        },
      });
    }).toThrow(); // Array.push will throw on frozen array

    // Verify array unchanged
    expect((frozen as any).hypotheses.length).toBe(1);
  });

  it('FINAL-T-3: prevents deep nested mutations', () => {
    const artifact: Artifact = {
      artifactId: 'critique-mutate' as Uuid,
      sessionId: testSessionId,
      createdAt: testTimestamp,
      artifactType: 'critique',
      model: testModel,
      version: 1,
      target: { artifactId: 'plan-123' as Uuid, version: 1 },
      summary: 'Good but needs tests',
      findings: [
        {
          id: 'f1',
          category: 'gap',
          statement: 'Add tests',
          recommendation: 'Add unit tests',
          severity: 'high' as const,
        },
      ],
      tags: [],
    } as Artifact;

    const frozen = finalizeArtifact(artifact);

    // Verify nested findings are frozen
    expect(Object.isFrozen((frozen as any).findings)).toBe(true);
    expect(Object.isFrozen((frozen as any).findings[0])).toBe(true);

    // Attempt to mutate nested field (should throw in strict mode)
    expect(() => {
      (frozen as any).findings[0].severity = 'low';
    }).toThrow();

    // Verify mutation didn't happen
    expect((frozen as any).findings[0].severity).toBe('high');
  });
});
