// apps/service/src/provider/logging.test.ts
import { describe, test, expect } from 'vitest';
import type { ModelProvider, RenderedPrompt, ModelConfig, ProviderResult } from './types.js';
import { ProviderError } from './types.js';
import { LoggingModelProvider, hashPrompt } from './logging.js';
import type { Logger } from '../service/types.js';

// ========================================================================
// Test utilities
// ========================================================================

type LogCall = { level: string; obj: object; msg?: string };

function createMockLogger(): { logger: Logger; calls: LogCall[] } {
  const calls: LogCall[] = [];
  return {
    logger: {
      info: (obj: object, msg?: string) => { calls.push({ level: 'info', obj, msg }); },
      warn: (obj: object, msg?: string) => { calls.push({ level: 'warn', obj, msg }); },
      error: (obj: object, msg?: string) => { calls.push({ level: 'error', obj, msg }); },
    },
    calls,
  };
}

function createTestPrompt(overrides?: Partial<RenderedPrompt>): RenderedPrompt {
  return {
    system: 'You are a helpful planner.',
    user: 'Create a plan for implementing authentication.',
    metadata: { templateId: 'plan-v1', templateVersion: '1.0.0', artifactType: 'plan' },
    ...overrides,
  };
}

const TEST_CONFIG: ModelConfig = { temperature: 0.7, maxTokens: 4096 };

const TEST_RESULT: ProviderResult<string> = {
  content: '{"problemSummary":"Test plan","hypotheses":[{"id":"H-1","statement":"Test","falsification":{"test":"T","expectedIfTrue":"Y","expectedIfFalse":"N"}}]}',
  model: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
  usage: { inputTokens: 100, outputTokens: 50, latencyMs: 1200 },
};

function createSuccessProvider(result?: ProviderResult<string>): ModelProvider {
  return {
    generate: async () => result ?? TEST_RESULT,
  };
}

function createFailingProvider(error: ProviderError): ModelProvider {
  return {
    generate: async () => { throw error; },
  };
}

// ========================================================================
// Success path
// ========================================================================

describe('LoggingModelProvider -- success path', () => {
  test('LOG-1: logs success with metadata on successful generate', async () => {
    const { logger, calls } = createMockLogger();
    const wrapper = new LoggingModelProvider(createSuccessProvider(), logger);

    const result = await wrapper.generate(createTestPrompt(), TEST_CONFIG);

    expect(result).toBe(TEST_RESULT);
    expect(calls).toHaveLength(1);
    expect(calls[0].level).toBe('info');

    const logObj = calls[0].obj as Record<string, unknown>;
    expect(logObj.event).toBe('provider.generate.success');
    expect(logObj.model).toEqual({ vendor: 'anthropic', name: 'claude-sonnet-4-20250514' });
    expect(logObj.inputTokens).toBe(100);
    expect(logObj.outputTokens).toBe(50);
    expect(logObj.latencyMs).toBe(1200);
    expect(logObj.contentLength).toBe(TEST_RESULT.content.length);
  });

  test('LOG-2: logs prompt hash as hex string', async () => {
    const { logger, calls } = createMockLogger();
    const wrapper = new LoggingModelProvider(createSuccessProvider(), logger);

    await wrapper.generate(createTestPrompt(), TEST_CONFIG);

    const logObj = calls[0].obj as Record<string, unknown>;
    expect(typeof logObj.promptHash).toBe('string');
    expect(logObj.promptHash).toMatch(/^[0-9a-f]{16}$/);
  });

  test('LOG-3: prompt content does NOT appear in logs', async () => {
    const { logger, calls } = createMockLogger();
    const prompt = createTestPrompt({
      system: 'SENSITIVE_SYSTEM_PROMPT_CONTENT',
      user: 'SENSITIVE_USER_PROMPT_CONTENT',
    });
    const wrapper = new LoggingModelProvider(createSuccessProvider(), logger);

    await wrapper.generate(prompt, TEST_CONFIG);

    const logString = JSON.stringify(calls);
    expect(logString).not.toContain('SENSITIVE_SYSTEM_PROMPT_CONTENT');
    expect(logString).not.toContain('SENSITIVE_USER_PROMPT_CONTENT');
  });

  test('LOG-4: model response content does NOT appear in logs', async () => {
    const sensitiveResult: ProviderResult<string> = {
      content: 'SENSITIVE_MODEL_RESPONSE_CONTENT_THAT_MUST_NOT_BE_LOGGED',
      model: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
      usage: { inputTokens: 100, outputTokens: 50, latencyMs: 1200 },
    };
    const { logger, calls } = createMockLogger();
    const wrapper = new LoggingModelProvider(createSuccessProvider(sensitiveResult), logger);

    await wrapper.generate(createTestPrompt(), TEST_CONFIG);

    const logString = JSON.stringify(calls);
    expect(logString).not.toContain('SENSITIVE_MODEL_RESPONSE_CONTENT_THAT_MUST_NOT_BE_LOGGED');
    // Only content length should be logged
    const logObj = calls[0].obj as Record<string, unknown>;
    expect(logObj.contentLength).toBe(sensitiveResult.content.length);
  });

  test('LOG-5: returns exact same ProviderResult from inner provider', async () => {
    const { logger } = createMockLogger();
    const wrapper = new LoggingModelProvider(createSuccessProvider(), logger);

    const result = await wrapper.generate(createTestPrompt(), TEST_CONFIG);

    // Must be the exact same object reference
    expect(result).toBe(TEST_RESULT);
  });
});

// ========================================================================
// Failure path
// ========================================================================

describe('LoggingModelProvider -- failure path', () => {
  test('LOG-6: logs failure with error metadata on ProviderError', async () => {
    const providerError = new ProviderError('rate limited', 'RATE_LIMIT', {
      provider: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
      retryable: true,
    });
    const { logger, calls } = createMockLogger();
    const wrapper = new LoggingModelProvider(createFailingProvider(providerError), logger);

    await expect(wrapper.generate(createTestPrompt(), TEST_CONFIG)).rejects.toThrow(ProviderError);

    expect(calls).toHaveLength(1);
    expect(calls[0].level).toBe('error');

    const logObj = calls[0].obj as Record<string, unknown>;
    expect(logObj.event).toBe('provider.generate.failure');
    expect(logObj.errorCategory).toBe('RATE_LIMIT');
    expect(logObj.retryable).toBe(true);
    expect(logObj.provider).toEqual({ vendor: 'anthropic', name: 'claude-sonnet-4-20250514' });
  });

  test('LOG-7: re-throws the exact same ProviderError', async () => {
    const providerError = new ProviderError('auth failed', 'AUTH');
    const { logger } = createMockLogger();
    const wrapper = new LoggingModelProvider(createFailingProvider(providerError), logger);

    try {
      await wrapper.generate(createTestPrompt(), TEST_CONFIG);
      expect.fail('should have thrown');
    } catch (err) {
      // Must be the exact same error object
      expect(err).toBe(providerError);
    }
  });

  test('LOG-8: handles non-ProviderError gracefully', async () => {
    const unexpectedError = new Error('unexpected');
    const inner: ModelProvider = {
      generate: async () => { throw unexpectedError; },
    };
    const { logger, calls } = createMockLogger();
    const wrapper = new LoggingModelProvider(inner, logger);

    await expect(wrapper.generate(createTestPrompt(), TEST_CONFIG)).rejects.toThrow('unexpected');

    expect(calls).toHaveLength(1);
    expect(calls[0].level).toBe('error');

    const logObj = calls[0].obj as Record<string, unknown>;
    expect(logObj.event).toBe('provider.generate.failure');
    expect(logObj.errorCategory).toBe('UNKNOWN');
    expect(logObj.retryable).toBe(false);
  });

  test('LOG-9: vendor error message does NOT appear in failure logs', async () => {
    const providerError = new ProviderError(
      'Anthropic API: 429 Too Many Requests, retry after 30s at https://api.anthropic.com/v1/messages',
      'RATE_LIMIT',
      { provider: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' } },
    );
    const { logger, calls } = createMockLogger();
    const wrapper = new LoggingModelProvider(createFailingProvider(providerError), logger);

    await expect(wrapper.generate(createTestPrompt(), TEST_CONFIG)).rejects.toThrow(ProviderError);

    const logString = JSON.stringify(calls);
    expect(logString).not.toContain('429 Too Many Requests');
    expect(logString).not.toContain('api.anthropic.com');
    expect(logString).not.toContain('retry after 30s');
  });
});

// ========================================================================
// hashPrompt
// ========================================================================

describe('hashPrompt', () => {
  test('HASH-1: returns 16-character hex string', () => {
    const prompt = createTestPrompt();
    const hash = hashPrompt(prompt);
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
  });

  test('HASH-2: same prompt produces same hash', () => {
    const prompt = createTestPrompt();
    const hash1 = hashPrompt(prompt);
    const hash2 = hashPrompt(prompt);
    expect(hash1).toBe(hash2);
  });

  test('HASH-3: different prompts produce different hashes', () => {
    const prompt1 = createTestPrompt({ user: 'First prompt' });
    const prompt2 = createTestPrompt({ user: 'Second prompt' });
    const hash1 = hashPrompt(prompt1);
    const hash2 = hashPrompt(prompt2);
    expect(hash1).not.toBe(hash2);
  });
});

// ========================================================================
// Default logger behavior
// ========================================================================

describe('LoggingModelProvider -- default logger', () => {
  test('LOG-10: works without explicit logger (uses noopLogger)', async () => {
    const wrapper = new LoggingModelProvider(createSuccessProvider());

    // Should not throw even without a logger
    const result = await wrapper.generate(createTestPrompt(), TEST_CONFIG);
    expect(result).toBe(TEST_RESULT);
  });
});
