import { describe, it, expect } from 'vitest';
import { validateSessionId, validateArtifactId, validateBaseUrl } from './validation.js';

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
