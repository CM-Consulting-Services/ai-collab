import { describe, it, expect } from 'vitest';
import { getErrorGuidance, getErrorTitle } from '../../../components/error-guidance.js';

describe('Error Guidance Component', () => {
  describe('getErrorGuidance', () => {
    it('returns correct guidance for known error codes', () => {
      expect(getErrorGuidance('ORCHESTRATION_IN_PROGRESS')).toBe(
        'Wait for the current orchestration flow to complete or cancel it.'
      );

      expect(getErrorGuidance('PROVIDER_UNAVAILABLE')).toBe(
        'Check provider credentials and service status.'
      );

      expect(getErrorGuidance('BUDGET_EXCEEDED')).toBe(
        'Reduce context size or wait before retrying.'
      );
    });

    it('returns fallback guidance for unknown error codes', () => {
      const fallback = 'An error occurred. Check the output channel for details.';
      expect(getErrorGuidance('UNKNOWN_CODE')).toBe(fallback);
      expect(getErrorGuidance('')).toBe(fallback);
      expect(getErrorGuidance('NEW_ERROR_TYPE')).toBe(fallback);
    });
  });

  describe('getErrorTitle', () => {
    it('returns correct titles for known error codes', () => {
      expect(getErrorTitle('ORCHESTRATION_IN_PROGRESS')).toBe('Flow Already Running');
      expect(getErrorTitle('PROVIDER_UNAVAILABLE')).toBe('Provider Unavailable');
      expect(getErrorTitle('BUDGET_EXCEEDED')).toBe('Budget Exceeded');
      expect(getErrorTitle('VALIDATION_ERROR')).toBe('Validation Error');
    });

    it('returns fallback title for unknown error codes', () => {
      expect(getErrorTitle('UNKNOWN_CODE')).toBe('Error');
      expect(getErrorTitle('')).toBe('Error');
      expect(getErrorTitle('NEW_ERROR_TYPE')).toBe('Error');
    });
  });
});
