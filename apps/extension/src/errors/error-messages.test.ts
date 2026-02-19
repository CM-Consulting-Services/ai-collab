import { describe, it, expect } from 'vitest';
import { getUserMessage, isRetryable } from './error-messages.js';
import type { ErrorContext } from './types.js';

describe('error-messages', () => {
  describe('getUserMessage', () => {
    it('returns message for VALIDATION_ERROR', () => {
      const context: ErrorContext = { operation: 'Create Session' };
      const message = getUserMessage('VALIDATION_ERROR', context);
      expect(message).toContain('Create Session failed');
      expect(message).toContain('Invalid input');
    });

    it('returns message for NOT_FOUND', () => {
      const context: ErrorContext = { operation: 'Get Session' };
      const message = getUserMessage('NOT_FOUND', context);
      expect(message).toContain('Get Session failed');
      expect(message).toContain('Resource not found');
    });

    it('includes resource ID for NOT_FOUND errors', () => {
      const context: ErrorContext = {
        operation: 'Get Session',
        resourceId: '12345678-1234-1234-1234-123456789012'
      };
      const message = getUserMessage('NOT_FOUND', context);
      expect(message).toContain('12345678...');
    });

    it('does not truncate short IDs', () => {
      const context: ErrorContext = {
        operation: 'Get Session',
        resourceId: 'abc123'
      };
      const message = getUserMessage('NOT_FOUND', context);
      expect(message).toContain('abc123');
      expect(message).not.toContain('...');
    });

    it('returns message for CONFLICT', () => {
      const context: ErrorContext = { operation: 'Close Session' };
      const message = getUserMessage('CONFLICT', context);
      expect(message).toContain('Close Session failed');
      expect(message).toContain('Action not allowed in current state');
    });

    it('returns message for SESSION_CLOSED', () => {
      const context: ErrorContext = { operation: 'Update Session' };
      const message = getUserMessage('SESSION_CLOSED', context);
      expect(message).toContain('Update Session failed');
      expect(message).toContain('Session is closed');
    });

    it('returns message for INTERNAL_ERROR', () => {
      const context: ErrorContext = { operation: 'Create Session' };
      const message = getUserMessage('INTERNAL_ERROR', context);
      expect(message).toContain('Create Session failed');
      expect(message).toContain('Server error occurred');
    });

    it('returns message for PROVIDER_UNAVAILABLE', () => {
      const context: ErrorContext = { operation: 'Start Orchestration' };
      const message = getUserMessage('PROVIDER_UNAVAILABLE', context);
      expect(message).toContain('Start Orchestration failed');
      expect(message).toContain('Service provider unavailable');
    });

    it('returns message for ORCHESTRATION_TIMEOUT', () => {
      const context: ErrorContext = { operation: 'Start Orchestration' };
      const message = getUserMessage('ORCHESTRATION_TIMEOUT', context);
      expect(message).toContain('Start Orchestration failed');
      expect(message).toContain('Operation timed out');
    });

    it('returns message without operation prefix when operation not provided', () => {
      const context: ErrorContext = { operation: '' };
      const message = getUserMessage('INTERNAL_ERROR', context);
      expect(message).not.toContain('failed:');
      expect(message).toContain('Server error occurred');
    });

    it('handles all protocol error codes', () => {
      const context: ErrorContext = { operation: 'Test' };
      const errorCodes = [
        'VALIDATION_ERROR',
        'NOT_FOUND',
        'CONFLICT',
        'INTERNAL_ERROR',
        'SESSION_CLOSED',
        'REFERENCE_INVALID',
        'VERSION_CONFLICT',
        'ORCHESTRATION_IN_PROGRESS',
        'PROVIDER_UNAVAILABLE',
        'BUDGET_EXCEEDED',
        'ORCHESTRATION_TIMEOUT',
        'BACKPRESSURE_EXCEEDED'
      ] as const;

      for (const code of errorCodes) {
        const message = getUserMessage(code, context);
        expect(message).toBeTruthy();
        expect(message.length).toBeGreaterThan(0);
      }
    });
  });

  describe('isRetryable', () => {
    it('returns true for INTERNAL_ERROR', () => {
      expect(isRetryable('INTERNAL_ERROR')).toBe(true);
    });

    it('returns true for ORCHESTRATION_TIMEOUT', () => {
      expect(isRetryable('ORCHESTRATION_TIMEOUT')).toBe(true);
    });

    it('returns false for VALIDATION_ERROR', () => {
      expect(isRetryable('VALIDATION_ERROR')).toBe(false);
    });

    it('returns false for NOT_FOUND', () => {
      expect(isRetryable('NOT_FOUND')).toBe(false);
    });

    it('returns false for CONFLICT', () => {
      expect(isRetryable('CONFLICT')).toBe(false);
    });

    it('returns false for SESSION_CLOSED', () => {
      expect(isRetryable('SESSION_CLOSED')).toBe(false);
    });

    it('returns false for PROVIDER_UNAVAILABLE', () => {
      expect(isRetryable('PROVIDER_UNAVAILABLE')).toBe(false);
    });

    it('returns false for all other error codes', () => {
      const nonRetryableCodes = [
        'REFERENCE_INVALID',
        'VERSION_CONFLICT',
        'ORCHESTRATION_IN_PROGRESS',
        'BUDGET_EXCEEDED',
        'BACKPRESSURE_EXCEEDED'
      ] as const;

      for (const code of nonRetryableCodes) {
        expect(isRetryable(code)).toBe(false);
      }
    });
  });
});
