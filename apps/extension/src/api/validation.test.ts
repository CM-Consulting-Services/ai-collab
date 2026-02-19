import { describe, it, expect } from 'vitest';
import { validateSessionId, validateArtifactId, validateFlowId, validateBaseUrl, validateVersion, validateVersionInput } from './validation.js';

describe('validation', () => {
  describe('validateSessionId', () => {
    it('returns null for valid session ID', () => {
      expect(validateSessionId('valid-id')).toBeNull();
      expect(validateSessionId('uuid-format-id')).toBeNull();
    });

    it('returns error for empty session ID', () => {
      const result = validateSessionId('');
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.errorCode).toBe('VALIDATION_ERROR');
          expect(result.error.message).toContain('sessionId is required');
        }
      }
    });

    it('returns error for whitespace-only session ID', () => {
      const result = validateSessionId('   ');
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        }
      }
    });
  });

  describe('validateArtifactId', () => {
    it('returns null for valid artifact ID', () => {
      expect(validateArtifactId('valid-id')).toBeNull();
      expect(validateArtifactId('artifact-123')).toBeNull();
    });

    it('returns error for empty artifact ID', () => {
      const result = validateArtifactId('');
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.errorCode).toBe('VALIDATION_ERROR');
          expect(result.error.message).toContain('artifactId is required');
        }
      }
    });

    it('returns error for whitespace-only artifact ID', () => {
      const result = validateArtifactId('   ');
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        }
      }
    });
  });

  // WBS 13.4.x: Flow ID validation
  describe('validateFlowId', () => {
    it('returns null for valid flow ID (13.4.x-flow-id-valid)', () => {
      expect(validateFlowId('valid-id')).toBeNull();
      expect(validateFlowId('flow-123')).toBeNull();
    });

    it('returns error for empty flow ID (13.4.x-flow-id-empty)', () => {
      const result = validateFlowId('');
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.errorCode).toBe('VALIDATION_ERROR');
          expect(result.error.message).toContain('flowId is required');
        }
      }
    });

    it('returns error for whitespace-only flow ID (13.4.x-flow-id-whitespace)', () => {
      const result = validateFlowId('   ');
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        }
      }
    });
  });

  // WBS 14.1.3: Version validation
  describe('validateVersion', () => {
    it('returns true for positive integers (14.1.3-version-valid)', () => {
      expect(validateVersion(1)).toBe(true);
      expect(validateVersion(42)).toBe(true);
      expect(validateVersion(1000)).toBe(true);
    });

    it('returns false for zero (14.1.3-version-zero)', () => {
      expect(validateVersion(0)).toBe(false);
    });

    it('returns false for negative integers (14.1.3-version-negative)', () => {
      expect(validateVersion(-1)).toBe(false);
      expect(validateVersion(-100)).toBe(false);
    });

    it('returns false for non-integer numbers (14.1.3-version-float)', () => {
      expect(validateVersion(1.5)).toBe(false);
      expect(validateVersion(0.1)).toBe(false);
    });

    it('returns false for non-finite numbers (14.1.3-version-nonfinite)', () => {
      expect(validateVersion(Infinity)).toBe(false);
      expect(validateVersion(-Infinity)).toBe(false);
      expect(validateVersion(NaN)).toBe(false);
    });

    it('returns false for non-number types (14.1.3-version-type)', () => {
      expect(validateVersion('1')).toBe(false);
      expect(validateVersion(null)).toBe(false);
      expect(validateVersion(undefined)).toBe(false);
      expect(validateVersion(true)).toBe(false);
      expect(validateVersion({})).toBe(false);
    });
  });

  describe('validateVersionInput', () => {
    it('returns null for valid positive integer (14.1.3-versioninput-valid)', () => {
      expect(validateVersionInput(1)).toBeNull();
      expect(validateVersionInput(5)).toBeNull();
    });

    it('returns error for zero (14.1.3-versioninput-zero)', () => {
      const result = validateVersionInput(0);
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.errorCode).toBe('VALIDATION_ERROR');
          expect(result.error.message).toContain('version must be a positive integer');
        }
      }
    });

    it('returns error for negative (14.1.3-versioninput-negative)', () => {
      const result = validateVersionInput(-1);
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        }
      }
    });

    it('returns error for float (14.1.3-versioninput-float)', () => {
      const result = validateVersionInput(1.5);
      expect(result).not.toBeNull();
      if (result) {
        expect(result.ok).toBe(false);
      }
    });
  });

  describe('validateBaseUrl', () => {
    it('returns null for valid URLs', () => {
      expect(validateBaseUrl('http://localhost:3000')).toBeNull();
      expect(validateBaseUrl('https://api.example.com')).toBeNull();
      expect(validateBaseUrl('http://127.0.0.1:8080')).toBeNull();
    });

    it('returns error message for invalid URLs', () => {
      const result = validateBaseUrl('not-a-url');
      expect(result).not.toBeNull();
      expect(result).toContain('Invalid baseURL');
    });

    it('returns error for empty URL', () => {
      const result = validateBaseUrl('');
      expect(result).not.toBeNull();
    });
  });
});
