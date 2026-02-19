// apps/service/src/provider/__fixtures__/fixtures.test.ts
import { describe, test, expect } from 'vitest';
import {
  PlanArtifact,
  CritiqueArtifact,
  DecisionArtifact,
  PatchArtifact,
} from '@ai-collab/protocol';
import {
  ANTHROPIC_PLAN_RESPONSE,
  OPENAI_PLAN_RESPONSE,
  ANTHROPIC_CRITIQUE_RESPONSE,
  OPENAI_CRITIQUE_RESPONSE,
  ANTHROPIC_DECISION_RESPONSE,
  OPENAI_DECISION_RESPONSE,
  ANTHROPIC_PATCH_RESPONSE,
  OPENAI_PATCH_RESPONSE,
} from './index.js';

/**
 * Wraps fixture content (which contains the artifact body fields) with
 * ArtifactBase fields to create a complete artifact for schema validation.
 *
 * This mirrors what the service layer does: it receives raw content from
 * the provider, parses it as JSON, and merges it with base fields.
 */
function wrapWithBase(
  content: string,
  artifactType: 'plan' | 'critique' | 'decision' | 'patch',
  overrides: Record<string, unknown> = {},
) {
  const body = JSON.parse(content);
  return {
    artifactId: '550e8400-e29b-41d4-a716-446655440000',
    artifactType,
    sessionId: 'test-session-id',
    version: 1,
    createdAt: '2026-02-10T12:00:00.000Z',
    model: { vendor: 'test', name: 'test-model' },
    tags: [],
    ...body,
    ...overrides,
  };
}

describe('Provider Fixture Library -- Schema Validation', () => {
  // ========================================================================
  // Plan fixtures
  // ========================================================================

  test('FIX-VAL-1: Anthropic plan fixture passes PlanArtifact schema', () => {
    const artifact = wrapWithBase(ANTHROPIC_PLAN_RESPONSE.content, 'plan');
    const result = PlanArtifact.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  test('FIX-VAL-2: OpenAI plan fixture passes PlanArtifact schema', () => {
    const artifact = wrapWithBase(OPENAI_PLAN_RESPONSE.content, 'plan');
    const result = PlanArtifact.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  // ========================================================================
  // Critique fixtures
  // ========================================================================

  test('FIX-VAL-3: Anthropic critique fixture passes CritiqueArtifact schema', () => {
    const artifact = wrapWithBase(ANTHROPIC_CRITIQUE_RESPONSE.content, 'critique', {
      target: { artifactId: '550e8400-e29b-41d4-a716-446655440001', version: 1 },
    });
    const result = CritiqueArtifact.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  test('FIX-VAL-4: OpenAI critique fixture passes CritiqueArtifact schema', () => {
    const artifact = wrapWithBase(OPENAI_CRITIQUE_RESPONSE.content, 'critique', {
      target: { artifactId: '550e8400-e29b-41d4-a716-446655440001', version: 1 },
    });
    const result = CritiqueArtifact.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  // ========================================================================
  // Decision fixtures
  // ========================================================================

  test('FIX-VAL-5: Anthropic decision fixture passes DecisionArtifact schema', () => {
    const artifact = wrapWithBase(ANTHROPIC_DECISION_RESPONSE.content, 'decision', {
      considered: [{ artifactId: '550e8400-e29b-41d4-a716-446655440001', version: 1 }],
    });
    const result = DecisionArtifact.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  test('FIX-VAL-6: OpenAI decision fixture passes DecisionArtifact schema', () => {
    const artifact = wrapWithBase(OPENAI_DECISION_RESPONSE.content, 'decision', {
      considered: [{ artifactId: '550e8400-e29b-41d4-a716-446655440001', version: 1 }],
    });
    const result = DecisionArtifact.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  // ========================================================================
  // Patch fixtures
  // ========================================================================

  test('FIX-VAL-7: Anthropic patch fixture passes PatchArtifact schema', () => {
    const artifact = wrapWithBase(ANTHROPIC_PATCH_RESPONSE.content, 'patch', {
      appliesTo: { artifactId: '550e8400-e29b-41d4-a716-446655440001', version: 1 },
    });
    const result = PatchArtifact.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  test('FIX-VAL-8: OpenAI patch fixture passes PatchArtifact schema', () => {
    const artifact = wrapWithBase(OPENAI_PATCH_RESPONSE.content, 'patch', {
      appliesTo: { artifactId: '550e8400-e29b-41d4-a716-446655440001', version: 1 },
    });
    const result = PatchArtifact.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  // ========================================================================
  // Structural consistency
  // ========================================================================

  test('FIX-STRUCT-1: All fixtures have valid ProviderResult shape', () => {
    const allFixtures = [
      ANTHROPIC_PLAN_RESPONSE,
      OPENAI_PLAN_RESPONSE,
      ANTHROPIC_CRITIQUE_RESPONSE,
      OPENAI_CRITIQUE_RESPONSE,
      ANTHROPIC_DECISION_RESPONSE,
      OPENAI_DECISION_RESPONSE,
      ANTHROPIC_PATCH_RESPONSE,
      OPENAI_PATCH_RESPONSE,
    ];

    for (const fixture of allFixtures) {
      expect(fixture).toHaveProperty('content');
      expect(fixture).toHaveProperty('model');
      expect(fixture).toHaveProperty('usage');
      expect(fixture.model).toHaveProperty('vendor');
      expect(fixture.model).toHaveProperty('name');
      expect(fixture.usage).toHaveProperty('inputTokens');
      expect(fixture.usage).toHaveProperty('outputTokens');
      expect(fixture.usage).toHaveProperty('latencyMs');
      expect(typeof fixture.content).toBe('string');
      // Content must be valid JSON
      expect(() => JSON.parse(fixture.content)).not.toThrow();
    }
  });

  test('FIX-STRUCT-2: Fixture content is valid JSON', () => {
    const allFixtures = [
      ANTHROPIC_PLAN_RESPONSE,
      OPENAI_PLAN_RESPONSE,
      ANTHROPIC_CRITIQUE_RESPONSE,
      OPENAI_CRITIQUE_RESPONSE,
      ANTHROPIC_DECISION_RESPONSE,
      OPENAI_DECISION_RESPONSE,
      ANTHROPIC_PATCH_RESPONSE,
      OPENAI_PATCH_RESPONSE,
    ];

    for (const fixture of allFixtures) {
      const parsed = JSON.parse(fixture.content);
      expect(typeof parsed).toBe('object');
      expect(parsed).not.toBeNull();
    }
  });
});
