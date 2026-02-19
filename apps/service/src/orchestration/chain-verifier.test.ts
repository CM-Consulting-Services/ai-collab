import { describe, it, expect } from 'vitest';
import type { Artifact } from '@ai-collab/protocol';
import { verifyCausalChain } from './chain-verifier.js';
import {
  sessionId,
  otherSessionId,
  validPlan,
  validCritique,
  validDecision,
  validPatch
} from './test-fixtures.js';

describe('Chain Verifier', () => {
  describe('CV-CHAIN-1: Valid complete chain', () => {
    it('should return ok:true with valid:true for a valid chain', () => {
      const artifacts = [validPlan, validCritique, validDecision, validPatch];
      const result = verifyCausalChain(artifacts, sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(true);
        expect(result.data.brokenLinks).toHaveLength(0);
      }
    });
  });

  describe('CV-MISSING-REF-1: Missing Plan reference', () => {
    it('should return ok:true with valid:false when Critique target is missing', () => {
      const artifacts = [validCritique]; // Plan is missing
      const result = verifyCausalChain(artifacts, sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(false);
        expect(result.data.brokenLinks).toHaveLength(1);
        const critique = validCritique as Extract<Artifact, { artifactType: 'critique' }>;
        expect(result.data.brokenLinks[0]).toMatchObject({
          from: { artifactId: validCritique.artifactId, version: validCritique.version },
          to: critique.target,
          reason: expect.stringContaining('not found')
        });
      }
    });
  });

  describe('CV-MISSING-REF-2: Missing Critique reference', () => {
    it('should return ok:true with valid:false when Decision considered artifact is missing', () => {
      const artifacts = [validPlan, validDecision]; // Critique is missing
      const result = verifyCausalChain(artifacts, sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(false);
        expect(result.data.brokenLinks.length).toBeGreaterThan(0);
        const critiqueBrokenLink = result.data.brokenLinks.find(
          link => link.to.artifactId === validCritique.artifactId
        );
        expect(critiqueBrokenLink).toBeDefined();
      }
    });
  });

  describe('CV-MISSING-REF-3: Missing Decision reference', () => {
    it('should return ok:true with valid:false when Patch appliesTo is missing', () => {
      const artifacts = [validPatch]; // Decision is missing
      const result = verifyCausalChain(artifacts, sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(false);
        expect(result.data.brokenLinks).toHaveLength(1);
        const patch = validPatch as Extract<Artifact, { artifactType: 'patch' }>;
        expect(result.data.brokenLinks[0]).toMatchObject({
          from: { artifactId: validPatch.artifactId, version: validPatch.version },
          to: patch.appliesTo,
          reason: expect.stringContaining('not found')
        });
      }
    });
  });

  describe('CV-SESSION-MISMATCH-1: Cross-session reference', () => {
    it('should return ok:true with valid:false when referenced artifact has different sessionId', () => {
      const crossSessionPlan: Artifact = {
        ...validPlan,
        sessionId: otherSessionId
      };
      const artifacts = [crossSessionPlan, validCritique];
      const result = verifyCausalChain(artifacts, sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(false);
        expect(result.data.brokenLinks).toHaveLength(1);
        const critique = validCritique as Extract<Artifact, { artifactType: 'critique' }>;
        expect(result.data.brokenLinks[0]).toMatchObject({
          from: { artifactId: validCritique.artifactId, version: validCritique.version },
          to: critique.target,
          reason: expect.stringContaining('different session')
        });
      }
    });
  });

  describe('CV-PARTIAL-CHAIN-1: Partial chain without broken links', () => {
    it('should return ok:true with valid:true for Plan + Critique only (no broken links)', () => {
      const artifacts = [validPlan, validCritique];
      const result = verifyCausalChain(artifacts, sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(true);
        expect(result.data.brokenLinks).toHaveLength(0);
      }
    });

    it('should return ok:true with valid:true for Plan only (no references to validate)', () => {
      const artifacts = [validPlan];
      const result = verifyCausalChain(artifacts, sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(true);
        expect(result.data.brokenLinks).toHaveLength(0);
      }
    });
  });

  describe('CV-EMPTY-1: Empty artifact set', () => {
    it('should return ok:true with valid:true for empty artifact array', () => {
      const artifacts: Artifact[] = [];
      const result = verifyCausalChain(artifacts, sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.valid).toBe(true);
        expect(result.data.brokenLinks).toHaveLength(0);
      }
    });
  });
});
