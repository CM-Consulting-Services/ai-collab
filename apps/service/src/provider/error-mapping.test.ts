// apps/service/src/provider/error-mapping.test.ts
//
// Cross-adapter error mapping contract tests.
// Verifies all ProviderErrorCategory values map to valid protocol error codes
// with client-safe messages (per reviewer correction B: assert invariants,
// not exact message strings).

import { describe, test, expect } from 'vitest';
import type { ProviderErrorCategory } from './types.js';
import { ProviderError } from './types.js';
import { mapProviderErrorToServiceError } from './errors.js';

/** All defined ProviderErrorCategory values. */
const ALL_CATEGORIES: ProviderErrorCategory[] = [
  'RATE_LIMIT',
  'AUTH',
  'NETWORK',
  'INVALID_RESPONSE',
  'INTERNAL',
];

/** Valid protocol ErrorCode values that the mapping may produce. */
const VALID_ERROR_CODES = [
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'CONFLICT',
  'INTERNAL_ERROR',
  'SESSION_CLOSED',
  'REFERENCE_INVALID',
  'VERSION_CONFLICT',
];

describe('Cross-Adapter Error Mapping Contract (8.4.5)', () => {
  test('ERRMAP-1: mapProviderErrorToServiceError handles all 5 ProviderErrorCategory values', () => {
    for (const category of ALL_CATEGORIES) {
      const error = new ProviderError(
        `Test ${category} error`,
        category,
        { provider: { vendor: 'test', name: 'test-model' } },
      );

      const result = mapProviderErrorToServiceError(error);

      // Must produce a valid ServiceError shape
      expect(result).toHaveProperty('errorCode');
      expect(result).toHaveProperty('message');
      expect(typeof result.errorCode).toBe('string');
      expect(typeof result.message).toBe('string');

      // errorCode must be a valid protocol ErrorCode
      expect(VALID_ERROR_CODES).toContain(result.errorCode);

      // message must be a non-empty client-safe string
      expect(result.message.length).toBeGreaterThan(0);

      // message must NOT contain the original vendor error message
      expect(result.message).not.toContain(`Test ${category} error`);
    }
  });

  test('ERRMAP-3: mapping is deterministic (same input produces same output)', () => {
    for (const category of ALL_CATEGORIES) {
      const error1 = new ProviderError('msg1', category);
      const error2 = new ProviderError('msg2', category);

      const result1 = mapProviderErrorToServiceError(error1);
      const result2 = mapProviderErrorToServiceError(error2);

      // Same category always produces same errorCode and message
      expect(result1.errorCode).toBe(result2.errorCode);
      expect(result1.message).toBe(result2.message);
    }
  });

  // Per reviewer correction B: Assert INVARIANTS, not exact message strings.
  // The following tests verify the contract without coupling to message format.

  test('ERRMAP-INVARIANT-1: all error messages are client-safe (no vendor-specific details)', () => {
    const vendorSpecificTerms = [
      'Anthropic',
      'OpenAI',
      'sk-proj',
      'API key',
      'ECONNREFUSED',
      'api.openai.com',
      'api.anthropic.com',
      '429',
      '500',
      '503',
      'retry-after',
    ];

    for (const category of ALL_CATEGORIES) {
      const error = new ProviderError(
        'Anthropic API rate limit: 429 Too Many Requests, retry-after: 30s',
        category,
        { provider: { vendor: 'anthropic', name: 'claude' } },
      );
      const result = mapProviderErrorToServiceError(error);

      // Message must NOT contain vendor-specific details
      for (const term of vendorSpecificTerms) {
        expect(result.message.toLowerCase()).not.toContain(term.toLowerCase());
      }
    }
  });

  test('ERRMAP-INVARIANT-2: all error codes are valid protocol ErrorCode values', () => {
    for (const category of ALL_CATEGORIES) {
      const error = new ProviderError('error', category);
      const result = mapProviderErrorToServiceError(error);
      expect(VALID_ERROR_CODES).toContain(result.errorCode);
    }
  });

  test('ERRMAP-INVARIANT-3: error messages are non-empty and meaningful', () => {
    for (const category of ALL_CATEGORIES) {
      const error = new ProviderError('vendor error details', category);
      const result = mapProviderErrorToServiceError(error);

      // Message must be non-empty
      expect(result.message.length).toBeGreaterThan(0);

      // Message should contain the word "provider" or "error" (generic indicators)
      const lowerMessage = result.message.toLowerCase();
      const hasMeaningfulContent =
        lowerMessage.includes('provider') ||
        lowerMessage.includes('error') ||
        lowerMessage.includes('failed') ||
        lowerMessage.includes('invalid');
      expect(hasMeaningfulContent).toBe(true);
    }
  });

  test('ERRMAP-INVARIANT-4: vendor details preserved in ServiceError.details but not in message', () => {
    const categories: ProviderErrorCategory[] = ['RATE_LIMIT', 'AUTH', 'NETWORK'];

    for (const category of categories) {
      const error = new ProviderError('vendor-specific detail', category, {
        provider: { vendor: 'test-vendor', name: 'test-model' },
      });
      const result = mapProviderErrorToServiceError(error);

      // Message must be client-safe (no vendor name)
      expect(result.message).not.toContain('test-vendor');

      // Details should carry vendor name for server-side logging
      expect(result.details).toHaveProperty('vendor', 'test-vendor');
    }
  });

  test('ERRMAP-INVARIANT-5: deterministic mapping per category across different error messages', () => {
    // Same category with different messages should produce same errorCode and message
    const testMessages = [
      'Error message 1',
      'Error message 2',
      'Completely different error',
      'Yet another error with different details',
    ];

    for (const category of ALL_CATEGORIES) {
      const results = testMessages.map((msg) => {
        const error = new ProviderError(msg, category);
        return mapProviderErrorToServiceError(error);
      });

      // All results for this category should have the same errorCode
      const errorCodes = results.map((r) => r.errorCode);
      expect(new Set(errorCodes).size).toBe(1);

      // All results for this category should have the same message
      const messages = results.map((r) => r.message);
      expect(new Set(messages).size).toBe(1);
    }
  });
});
