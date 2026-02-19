import { describe, it, expect } from 'vitest';
import type { Artifact } from '@ai-collab/protocol';
import { revalidateArtifacts } from './schema-validator.js';
import { sessionId, validPlan, validCritique } from './test-fixtures.js';

describe('Schema Validator', () => {
  describe('CV-SCHEMA-1: All valid artifacts', () => {
    it('should return ok:true with valid:true when all artifacts are valid', () => {
      const artifacts = [validPlan, validCritique];
      const result = revalidateArtifacts(artifacts);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(true);
        expect(result.data.invalidArtifacts).toHaveLength(0);
      }
    });

    it('should return ok:true with valid:true for empty artifact array', () => {
      const artifacts: Artifact[] = [];
      const result = revalidateArtifacts(artifacts);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(true);
        expect(result.data.invalidArtifacts).toHaveLength(0);
      }
    });
  });

  describe('CV-SCHEMA-INVALID-1: Invalid artifact', () => {
    it('should return ok:true with valid:false when artifact violates schema', () => {
      // Create invalid artifact by casting - missing required fields
      const invalidArtifact = {
        artifactType: 'plan',
        artifactId: '550e8400-e29b-41d4-a716-446655440012',
        version: 1,
        sessionId,
        createdAt: '2026-02-10T12:00:00Z',
        model: { vendor: 'anthropic', name: 'claude-sonnet-4.5', version: '20250929' },
        // Missing problemSummary, assumptions, unknowns, hypotheses (all required fields)
      } as unknown as Artifact;

      const artifacts = [invalidArtifact];
      const result = revalidateArtifacts(artifacts);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(false);
        expect(result.data.invalidArtifacts).toHaveLength(1);
        expect(result.data.invalidArtifacts[0].artifactId).toBe(invalidArtifact.artifactId);
        expect(result.data.invalidArtifacts[0].artifactType).toBe('plan');
        expect(result.data.invalidArtifacts[0].errors.length).toBeGreaterThan(0);
      }
    });
  });

  describe('CV-SCHEMA-INVALID-2: Multiple invalid artifacts', () => {
    it('should return ok:true with valid:false when multiple artifacts are invalid', () => {
      const invalidPlan = {
        artifactType: 'plan',
        artifactId: '550e8400-e29b-41d4-a716-446655440012',
        version: 1,
        sessionId,
        // Missing required fields
      } as unknown as Artifact;

      const invalidCritique = {
        artifactType: 'critique',
        artifactId: '550e8400-e29b-41d4-a716-446655440013',
        version: 1,
        sessionId,
        // Missing required fields
      } as unknown as Artifact;

      const artifacts = [invalidPlan, invalidCritique, validPlan];
      const result = revalidateArtifacts(artifacts);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(false);
        expect(result.data.invalidArtifacts).toHaveLength(2);
        expect(result.data.invalidArtifacts.map(a => a.artifactId)).toContain(invalidPlan.artifactId);
        expect(result.data.invalidArtifacts.map(a => a.artifactId)).toContain(invalidCritique.artifactId);
      }
    });
  });

  describe('CV-SCHEMA-FAIL-1: Internal exception', () => {
    it('should return ok:false with INTERNAL_ERROR when unexpected exception occurs', () => {
      // Pass a deeply corrupted object that causes Zod to throw
      const corruptedArtifacts = [
        {
          get artifactId() {
            throw new Error('Unexpected access error');
          }
        }
      ] as unknown as Artifact[];

      const result = revalidateArtifacts(corruptedArtifacts);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.message).toContain('Unexpected error');
      }
    });
  });
});
