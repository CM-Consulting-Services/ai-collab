// apps/service/src/provider/index.test.ts
import { describe, test, expect } from 'vitest';
import {
  ProviderError,
  ProviderRegistry,
  ProviderRegistryError,
  mapProviderErrorToServiceError,
  LoggingModelProvider,
  hashPrompt,
  AnthropicProvider,
  OpenAIProvider,
  calculateBackoffDelay,
  sleep,
  executeWithRetry,
  validateModelConfig,
  BudgetGuard,
  BudgetExceededError,
  DEFAULT_BUDGET_CONFIG,
} from './index.js';

describe('Provider Package Exports', () => {
  test('EXP-1: all expected exports are accessible', () => {
    // Value exports (classes, functions)
    expect(ProviderError).toBeDefined();
    expect(ProviderRegistry).toBeDefined();
    expect(ProviderRegistryError).toBeDefined();
    expect(mapProviderErrorToServiceError).toBeDefined();
    expect(LoggingModelProvider).toBeDefined();
    expect(hashPrompt).toBeDefined();
    expect(AnthropicProvider).toBeDefined();
    expect(OpenAIProvider).toBeDefined();
    expect(calculateBackoffDelay).toBeDefined();
    expect(sleep).toBeDefined();
    expect(executeWithRetry).toBeDefined();
    expect(validateModelConfig).toBeDefined();
    expect(BudgetGuard).toBeDefined();
    expect(BudgetExceededError).toBeDefined();
    expect(DEFAULT_BUDGET_CONFIG).toBeDefined();

    // Verify they are the right kind
    expect(typeof ProviderError).toBe('function');
    expect(typeof ProviderRegistry).toBe('function');
    expect(typeof ProviderRegistryError).toBe('function');
    expect(typeof mapProviderErrorToServiceError).toBe('function');
    expect(typeof LoggingModelProvider).toBe('function');
    expect(typeof hashPrompt).toBe('function');
    expect(typeof AnthropicProvider).toBe('function');
    expect(typeof OpenAIProvider).toBe('function');
    expect(typeof calculateBackoffDelay).toBe('function');
    expect(typeof sleep).toBe('function');
    expect(typeof executeWithRetry).toBe('function');
    expect(typeof validateModelConfig).toBe('function');
    expect(typeof BudgetGuard).toBe('function');
    expect(typeof BudgetExceededError).toBe('function');
    expect(typeof DEFAULT_BUDGET_CONFIG).toBe('object');
  });

  test('EXP-2: ProviderError is constructable from barrel export', () => {
    const err = new ProviderError('test', 'INTERNAL');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.category).toBe('INTERNAL');
  });

  test('EXP-3: LoggingModelProvider is constructable from barrel export', () => {
    const mockProvider = {
      generate: async () => ({
        content: 'test',
        model: { vendor: 'test', name: 'test' },
        usage: { inputTokens: 1, outputTokens: 1, latencyMs: 1 },
      }),
    };
    const wrapper = new LoggingModelProvider(mockProvider);
    expect(wrapper).toBeDefined();
    expect(typeof wrapper.generate).toBe('function');
  });

  test('EXP-4: AnthropicProvider is constructable from barrel export', () => {
    const mockClient = {} as any; // Mock Anthropic SDK client
    const provider = new AnthropicProvider(
      mockClient,
      'claude-sonnet-4-20250514',
      { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
    );
    expect(provider).toBeDefined();
    expect(typeof provider.generate).toBe('function');
  });

  test('EXP-5: OpenAIProvider is constructable from barrel export', () => {
    const mockClient = {} as any; // Mock OpenAI SDK client
    const provider = new OpenAIProvider(
      mockClient,
      'gpt-4o',
      { vendor: 'openai', name: 'gpt-4o' },
    );
    expect(provider).toBeDefined();
    expect(typeof provider.generate).toBe('function');
  });
});
