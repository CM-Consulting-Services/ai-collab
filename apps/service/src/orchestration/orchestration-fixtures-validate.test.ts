// apps/service/src/orchestration/orchestration-fixtures-validate.test.ts
// WBS 9.6: Fixture validation tests

import { describe, it, expect } from 'vitest';
import { PlanArtifact, CritiqueArtifact, DecisionArtifact, PatchArtifact } from '@ai-collab/protocol';
import planFixture from '../../test/fixtures/orchestration/plan-output.json';
import critiqueFixture from '../../test/fixtures/orchestration/critique-output.json';
import decisionFixture from '../../test/fixtures/orchestration/decision-output.json';
import patchFixture from '../../test/fixtures/orchestration/patch-output.json';
import invalidCritiqueFixture from '../../test/fixtures/orchestration/invalid-critique-output.json';

describe('WBS 9.6: Orchestration Fixture Validation', () => {
  it('FIXTURE-VALIDATE-1: plan-output.json validates against PlanArtifact schema', () => {
    const result = PlanArtifact.safeParse(planFixture);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.artifactType).toBe('plan');
      expect(result.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');
      expect(result.data.version).toBe(1);
      expect(result.data.hypotheses.length).toBeGreaterThan(0);
    }
  });

  it('FIXTURE-VALIDATE-2: critique-output.json validates against CritiqueArtifact schema', () => {
    const result = CritiqueArtifact.safeParse(critiqueFixture);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.artifactType).toBe('critique');
      expect(result.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440002');
      expect(result.data.version).toBe(1);
      expect(result.data.target.artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');
      expect(result.data.findings.length).toBeGreaterThan(0);
    }
  });

  it('FIXTURE-VALIDATE-3: decision-output.json validates against DecisionArtifact schema', () => {
    const result = DecisionArtifact.safeParse(decisionFixture);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.artifactType).toBe('decision');
      expect(result.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440003');
      expect(result.data.version).toBe(1);
      expect(result.data.considered.length).toBeGreaterThan(0);
      expect(result.data.closesSession).toBe(false);
    }
  });

  it('FIXTURE-VALIDATE-4: patch-output.json validates against PatchArtifact schema', () => {
    const result = PatchArtifact.safeParse(patchFixture);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.artifactType).toBe('patch');
      expect(result.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440004');
      expect(result.data.version).toBe(1);
      expect(result.data.appliesTo.artifactId).toBe('550e8400-e29b-41d4-a716-446655440003');
      expect(result.data.targetFiles.length).toBeGreaterThan(0);
    }
  });

  it('FIXTURE-VALIDATE-5: invalid-critique-output.json fails CritiqueArtifact validation', () => {
    const result = CritiqueArtifact.safeParse(invalidCritiqueFixture);

    expect(result.success).toBe(false);
    if (!result.success) {
      // Verify that the validation error is about missing 'findings' field
      const errorString = result.error.toString().toLowerCase();
      expect(errorString).toContain('findings');
    }
  });

  it('FIXTURE-VALIDATE-6: Fixtures form valid causal chain (artifact references)', () => {
    // Parse all fixtures
    const plan = PlanArtifact.parse(planFixture);
    const critique = CritiqueArtifact.parse(critiqueFixture);
    const decision = DecisionArtifact.parse(decisionFixture);
    const patch = PatchArtifact.parse(patchFixture);

    // Verify reference chain
    expect(critique.target.artifactId).toBe(plan.artifactId);
    expect(critique.target.version).toBe(plan.version);

    expect(decision.considered).toContainEqual({ artifactId: plan.artifactId, version: plan.version });
    expect(decision.considered).toContainEqual({ artifactId: critique.artifactId, version: critique.version });

    expect(patch.appliesTo.artifactId).toBe(decision.artifactId);
    expect(patch.appliesTo.version).toBe(decision.version);
  });

  it('FIXTURE-VALIDATE-7: All fixtures share same sessionId', () => {
    const plan = PlanArtifact.parse(planFixture);
    const critique = CritiqueArtifact.parse(critiqueFixture);
    const decision = DecisionArtifact.parse(decisionFixture);
    const patch = PatchArtifact.parse(patchFixture);

    const sessionId = 'session-1';

    expect(plan.sessionId).toBe(sessionId);
    expect(critique.sessionId).toBe(sessionId);
    expect(decision.sessionId).toBe(sessionId);
    expect(patch.sessionId).toBe(sessionId);
  });

  it('FIXTURE-VALIDATE-8: All fixtures have version 1 (valid for first artifact in session)', () => {
    const plan = PlanArtifact.parse(planFixture);
    const critique = CritiqueArtifact.parse(critiqueFixture);
    const decision = DecisionArtifact.parse(decisionFixture);
    const patch = PatchArtifact.parse(patchFixture);

    expect(plan.version).toBe(1);
    expect(critique.version).toBe(1);
    expect(decision.version).toBe(1);
    expect(patch.version).toBe(1);

    // Version 1 artifacts should not have supersedesVersion
    expect(plan.supersedesVersion).toBeUndefined();
    expect(critique.supersedesVersion).toBeUndefined();
    expect(decision.supersedesVersion).toBeUndefined();
    expect(patch.supersedesVersion).toBeUndefined();
  });
});
