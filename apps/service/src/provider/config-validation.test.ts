// apps/service/src/provider/config-validation.test.ts
import { describe, test, expect } from 'vitest';
import { validateModelConfig } from './config-validation.js';
import { ProviderError } from './types.js';

describe('validateModelConfig', () => {
  // ========================================================================
  // Valid configs pass through
  // ========================================================================

  test('CONFIG-1: empty config passes validation', () => {
    const config = {};
    expect(validateModelConfig(config)).toEqual({});
  });

  test('CONFIG-2: valid full config passes validation', () => {
    const config = {
      temperature: 0.7,
      maxTokens: 4096,
      stopSequences: ['STOP'] as readonly string[],
    };
    const result = validateModelConfig(config);
    expect(result).toEqual(config);
  });

  test('CONFIG-3: boundary temperature values are valid', () => {
    expect(validateModelConfig({ temperature: 0 })).toEqual({ temperature: 0 });
    expect(validateModelConfig({ temperature: 2 })).toEqual({ temperature: 2 });
    expect(validateModelConfig({ temperature: 1.5 })).toEqual({ temperature: 1.5 });
  });

  test('CONFIG-4: maxTokens = 1 is valid (minimum positive integer)', () => {
    expect(validateModelConfig({ maxTokens: 1 })).toEqual({ maxTokens: 1 });
  });

  test('CONFIG-5: stopSequences at max length is valid', () => {
    const sequences = Array.from({ length: 16 }, (_, i) => `stop-${i}`) as readonly string[];
    expect(validateModelConfig({ stopSequences: sequences })).toEqual({
      stopSequences: sequences,
    });
  });

  test('CONFIG-6: empty stopSequences array is valid', () => {
    expect(validateModelConfig({ stopSequences: [] })).toEqual({
      stopSequences: [],
    });
  });

  // ========================================================================
  // Invalid configs throw ProviderError
  // ========================================================================

  test('CONFIG-7: temperature below 0 throws ProviderError', () => {
    expect(() => validateModelConfig({ temperature: -0.1 })).toThrow(
      ProviderError,
    );
    try {
      validateModelConfig({ temperature: -1 });
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
      expect((err as ProviderError).message).toContain('temperature');
    }
  });

  test('CONFIG-8: temperature above 2 throws ProviderError', () => {
    expect(() => validateModelConfig({ temperature: 2.1 })).toThrow(
      ProviderError,
    );
    expect(() => validateModelConfig({ temperature: 100 })).toThrow(
      ProviderError,
    );
  });

  test('CONFIG-9: maxTokens <= 0 throws ProviderError', () => {
    expect(() => validateModelConfig({ maxTokens: 0 })).toThrow(ProviderError);
    expect(() => validateModelConfig({ maxTokens: -1 })).toThrow(ProviderError);
    expect(() => validateModelConfig({ maxTokens: -100 })).toThrow(
      ProviderError,
    );
    try {
      validateModelConfig({ maxTokens: 0 });
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
      expect((err as ProviderError).message).toContain('maxTokens');
    }
  });

  test('CONFIG-10: stopSequences exceeding max length throws ProviderError', () => {
    const sequences = Array.from(
      { length: 17 },
      (_, i) => `stop-${i}`,
    ) as readonly string[];
    expect(() => validateModelConfig({ stopSequences: sequences })).toThrow(
      ProviderError,
    );
    try {
      validateModelConfig({ stopSequences: sequences });
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
      expect((err as ProviderError).message).toContain('stopSequences');
    }
  });

  // ========================================================================
  // Edge cases
  // ========================================================================

  test('CONFIG-11: NaN temperature throws ProviderError', () => {
    expect(() => validateModelConfig({ temperature: NaN })).toThrow(
      ProviderError,
    );
  });

  test('CONFIG-12: Infinity maxTokens throws ProviderError', () => {
    expect(() => validateModelConfig({ maxTokens: Infinity })).toThrow(
      ProviderError,
    );
  });

  test('CONFIG-13: non-integer maxTokens throws ProviderError', () => {
    expect(() => validateModelConfig({ maxTokens: 4.5 })).toThrow(
      ProviderError,
    );
  });
});
