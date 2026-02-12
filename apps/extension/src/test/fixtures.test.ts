/**
 * Unit tests for protocol fixtures.
 */

import { describe, it, expect } from 'vitest';
import {
  createSessionFixture,
  createPlanFixture,
  createCritiqueFixture,
  createDecisionFixture,
  createPatchFixture,
  createArtifactFixture
} from './fixtures';

describe('createSessionFixture', () => {
  it('should create valid Session with default values', () => {
    const session = createSessionFixture();
    
    expect(session).toHaveProperty('sessionId');
    expect(session).toHaveProperty('state');
    expect(session).toHaveProperty('createdAt');
    expect(session).toHaveProperty('metadata');
    expect(session.state).toBe('open');
  });

  it('should accept overrides', () => {
    const session = createSessionFixture({
      sessionId: 'custom-session-id' as any,
      state: 'closed'
    });
    
    expect(session.sessionId).toBe('custom-session-id');
    expect(session.state).toBe('closed');
  });
});

describe('createPlanFixture', () => {
  it('should create valid Plan artifact', () => {
    const plan = createPlanFixture();
    
    expect(plan.artifactType).toBe('plan');
    expect(plan).toHaveProperty('artifactId');
    expect(plan).toHaveProperty('sessionId');
    expect(plan).toHaveProperty('version');
    expect(plan).toHaveProperty('createdAt');
    expect(plan).toHaveProperty('content');
    expect(plan.content).toHaveProperty('goal');
    expect(plan.content).toHaveProperty('context');
    expect(plan.content).toHaveProperty('constraints');
    expect(plan.content).toHaveProperty('hypothesis');
  });

  it('should accept overrides', () => {
    const plan = createPlanFixture({
      version: 2,
      content: {
        goal: 'Custom goal',
        context: 'Custom context',
        constraints: ['Custom constraint'],
        hypothesis: {
          approach: 'Custom approach',
          reasoning: 'Custom reasoning'
        }
      }
    });
    
    expect(plan.version).toBe(2);
    expect(plan.content.goal).toBe('Custom goal');
  });
});

describe('createCritiqueFixture', () => {
  it('should create valid Critique artifact', () => {
    const critique = createCritiqueFixture();
    
    expect(critique.artifactType).toBe('critique');
    expect(critique).toHaveProperty('content');
    expect(critique.content).toHaveProperty('targetArtifact');
    expect(critique.content).toHaveProperty('findings');
    expect(Array.isArray(critique.content.findings)).toBe(true);
    expect(critique.content.findings.length).toBeGreaterThan(0);
  });

  it('should have valid finding structure', () => {
    const critique = createCritiqueFixture();
    const finding = critique.content.findings[0];
    
    expect(finding).toHaveProperty('category');
    expect(finding).toHaveProperty('severity');
    expect(finding).toHaveProperty('description');
    expect(finding).toHaveProperty('evidence');
  });
});

describe('createDecisionFixture', () => {
  it('should create valid Decision artifact', () => {
    const decision = createDecisionFixture();
    
    expect(decision.artifactType).toBe('decision');
    expect(decision).toHaveProperty('content');
    expect(decision.content).toHaveProperty('decision');
    expect(decision.content).toHaveProperty('rationale');
    expect(decision.content).toHaveProperty('consideredArtifacts');
    expect(decision.content).toHaveProperty('closeSession');
    expect(Array.isArray(decision.content.consideredArtifacts)).toBe(true);
  });

  it('should reference multiple artifacts', () => {
    const decision = createDecisionFixture();
    
    expect(decision.content.consideredArtifacts.length).toBeGreaterThan(0);
    const ref = decision.content.consideredArtifacts[0];
    expect(ref).toHaveProperty('artifactId');
    expect(ref).toHaveProperty('version');
  });
});

describe('createPatchFixture', () => {
  it('should create valid Patch artifact', () => {
    const patch = createPatchFixture();
    
    expect(patch.artifactType).toBe('patch');
    expect(patch).toHaveProperty('content');
    expect(patch.content).toHaveProperty('description');
    expect(patch.content).toHaveProperty('hunks');
    expect(Array.isArray(patch.content.hunks)).toBe(true);
  });

  it('should have valid hunk structure', () => {
    const patch = createPatchFixture();
    const hunk = patch.content.hunks[0];
    
    expect(hunk).toHaveProperty('filePath');
    expect(hunk).toHaveProperty('diff');
    expect(typeof hunk.diff).toBe('string');
  });
});

describe('createArtifactFixture', () => {
  it('should create Plan by default', () => {
    const artifact = createArtifactFixture();
    
    expect(artifact.artifactType).toBe('plan');
  });

  it('should create specified artifact type', () => {
    const critique = createArtifactFixture('critique');
    expect(critique.artifactType).toBe('critique');
    
    const decision = createArtifactFixture('decision');
    expect(decision.artifactType).toBe('decision');
    
    const patch = createArtifactFixture('patch');
    expect(patch.artifactType).toBe('patch');
  });

  it('should pass overrides to specific fixture creator', () => {
    const plan = createArtifactFixture('plan', { version: 5 });
    expect(plan.version).toBe(5);
  });
});
