import { describe, it, expect } from 'vitest';
import { getArtifactIcon, getArtifactTypeLabel } from '../../utils/artifact-utils';

describe('artifact-utils', () => {
  describe('getArtifactIcon', () => {
    it('should return plan icon for plan type', () => {
      expect(getArtifactIcon('plan')).toBe('📋');
    });

    it('should return critique icon for critique type', () => {
      expect(getArtifactIcon('critique')).toBe('🔍');
    });

    it('should return decision icon for decision type', () => {
      expect(getArtifactIcon('decision')).toBe('✅');
    });

    it('should return patch icon for patch type', () => {
      expect(getArtifactIcon('patch')).toBe('🔧');
    });

    it('should return fallback icon for unknown type', () => {
      expect(getArtifactIcon('unknown' as any)).toBe('📄');
    });
  });

  describe('getArtifactTypeLabel', () => {
    it('should return Plan for plan type', () => {
      expect(getArtifactTypeLabel('plan')).toBe('Plan');
    });

    it('should return Critique for critique type', () => {
      expect(getArtifactTypeLabel('critique')).toBe('Critique');
    });

    it('should return Decision for decision type', () => {
      expect(getArtifactTypeLabel('decision')).toBe('Decision');
    });

    it('should return Patch for patch type', () => {
      expect(getArtifactTypeLabel('patch')).toBe('Patch');
    });

    it('should return Artifact for unknown type', () => {
      expect(getArtifactTypeLabel('unknown' as any)).toBe('Artifact');
    });
  });
});
