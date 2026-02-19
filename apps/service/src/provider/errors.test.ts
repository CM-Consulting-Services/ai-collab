// apps/service/src/provider/errors.test.ts
import { describe, test, expect } from 'vitest';
import { ProviderError } from './types.js';
import type { ProviderErrorCategory } from './types.js';
import { mapProviderErrorToServiceError } from './errors.js';

describe('mapProviderErrorToServiceError', () => {
  // ========================================================================
  // Category-to-ErrorCode mapping
  // ========================================================================

  test('ERR-MAP-1: RATE_LIMIT maps to INTERNAL_ERROR with client-safe message', () => {
    const error = new ProviderError('Anthropic API rate limit: 429 Too Many Requests', 'RATE_LIMIT');
    const result = mapProviderErrorToServiceError(error);
    expect(result.errorCode).toBe('INTERNAL_ERROR');
    expect(result.message).toBe('Provider rate limit exceeded');
  });

  test('ERR-MAP-2: AUTH maps to INTERNAL_ERROR with client-safe message', () => {
    const error = new ProviderError('Invalid API key: sk-ant-...redacted', 'AUTH');
    const result = mapProviderErrorToServiceError(error);
    expect(result.errorCode).toBe('INTERNAL_ERROR');
    expect(result.message).toBe('Provider authentication failed');
  });

  test('ERR-MAP-3: NETWORK maps to INTERNAL_ERROR with client-safe message', () => {
    const error = new ProviderError('ECONNREFUSED https://api.anthropic.com/v1/messages', 'NETWORK');
    const result = mapProviderErrorToServiceError(error);
    expect(result.errorCode).toBe('INTERNAL_ERROR');
    expect(result.message).toBe('Provider network error');
  });

  test('ERR-MAP-4: INVALID_RESPONSE maps to VALIDATION_ERROR with client-safe message', () => {
    const error = new ProviderError('JSON parse error at position 42 in response body', 'INVALID_RESPONSE');
    const result = mapProviderErrorToServiceError(error);
    expect(result.errorCode).toBe('VALIDATION_ERROR');
    expect(result.message).toBe('Provider returned invalid response');
  });

  test('ERR-MAP-5: INTERNAL maps to INTERNAL_ERROR with client-safe message', () => {
    const error = new ProviderError('Unexpected SDK error: NullPointerException in com.openai.internal', 'INTERNAL');
    const result = mapProviderErrorToServiceError(error);
    expect(result.errorCode).toBe('INTERNAL_ERROR');
    expect(result.message).toBe('Provider internal error');
  });

  // ========================================================================
  // Details and provider metadata
  // ========================================================================

  test('ERR-MAP-6: includes provider details when available', () => {
    const error = new ProviderError('rate limited', 'RATE_LIMIT', {
      provider: { vendor: 'anthropic', name: 'claude-sonnet' },
    });
    const result = mapProviderErrorToServiceError(error);
    expect(result.details).toEqual({
      vendor: 'anthropic',
      model: 'claude-sonnet',
      category: 'RATE_LIMIT',
      retryable: false,
    });
  });

  test('ERR-MAP-7: includes category and retryable when provider not set', () => {
    const error = new ProviderError('failed', 'INTERNAL');
    const result = mapProviderErrorToServiceError(error);
    expect(result.details).toEqual({
      category: 'INTERNAL',
      retryable: false,
    });
  });

  test('ERR-MAP-8: all categories produce valid ServiceError shape', () => {
    const categories: ProviderErrorCategory[] = [
      'RATE_LIMIT', 'AUTH', 'NETWORK', 'INVALID_RESPONSE', 'INTERNAL',
    ];

    for (const category of categories) {
      const error = new ProviderError(`test ${category}`, category);
      const result = mapProviderErrorToServiceError(error);
      expect(result).toHaveProperty('errorCode');
      expect(result).toHaveProperty('message');
      expect(result).toHaveProperty('details');
      expect(['INTERNAL_ERROR', 'VALIDATION_ERROR']).toContain(result.errorCode);
    }
  });

  // ========================================================================
  // Vendor detail leak prevention (UF-6)
  // ========================================================================

  test('ERR-MAP-9: vendor details do NOT leak into ServiceError.message', () => {
    const vendorMessages = [
      'Anthropic API rate limit: 429 Too Many Requests, retry after 30s',
      'Invalid API key: sk-ant-api03-XXXXXXXX',
      'ECONNREFUSED https://api.anthropic.com/v1/messages',
      'JSON parse error at position 42 in response from https://api.openai.com/v1/chat',
      'Unexpected SDK error: NullPointerException in com.openai.internal.HttpClient',
    ];
    const categories: ProviderErrorCategory[] = [
      'RATE_LIMIT', 'AUTH', 'NETWORK', 'INVALID_RESPONSE', 'INTERNAL',
    ];

    for (let i = 0; i < categories.length; i++) {
      const error = new ProviderError(vendorMessages[i], categories[i], {
        provider: { vendor: 'test-vendor', name: 'test-model' },
      });
      const result = mapProviderErrorToServiceError(error);

      // ServiceError.message must NOT contain any vendor-specific content
      expect(result.message).not.toContain('Anthropic');
      expect(result.message).not.toContain('openai');
      expect(result.message).not.toContain('api.anthropic.com');
      expect(result.message).not.toContain('api.openai.com');
      expect(result.message).not.toContain('sk-ant');
      expect(result.message).not.toContain('429');
      expect(result.message).not.toContain('NullPointerException');
      expect(result.message).not.toContain('ECONNREFUSED');

      // ServiceError.message must be one of the stable client-safe messages
      expect([
        'Provider rate limit exceeded',
        'Provider authentication failed',
        'Provider network error',
        'Provider returned invalid response',
        'Provider internal error',
      ]).toContain(result.message);
    }
  });

  test('ERR-MAP-10: retryable flag preserved in details', () => {
    const error = new ProviderError('rate limited', 'RATE_LIMIT', {
      provider: { vendor: 'anthropic', name: 'claude-sonnet' },
      retryable: true,
    });
    const result = mapProviderErrorToServiceError(error);
    expect(result.details).toHaveProperty('retryable', true);
  });
});
