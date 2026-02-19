// apps/service/src/provider/types.test.ts
import { describe, test, expect } from 'vitest';
import type {
  ModelProvider,
  ModelConfig,
  ProviderResult,
  RenderedPrompt,
  ProviderErrorCategory,
  ProviderUsage,
} from './types.js';
import { ProviderError } from './types.js';

describe('Provider Types — Type Compilation', () => {
  // TYPE-1: RenderedPrompt imported from @ai-collab/prompts compiles
  test('TYPE-1: RenderedPrompt matches canonical shape from @ai-collab/prompts', () => {
    const prompt: RenderedPrompt = {
      system: 'You are a planner.',
      user: 'Create a plan for X.',
      metadata: {
        templateId: 'plan-v1',
        templateVersion: '1.0.0',
        artifactType: 'plan',
      },
    };
    expect(prompt.system).toBe('You are a planner.');
    expect(prompt.metadata.artifactType).toBe('plan');
  });

  test('TYPE-2: ModelConfig accepts all optional fields', () => {
    const empty: ModelConfig = {};
    const full: ModelConfig = {
      temperature: 0.7,
      maxTokens: 4096,
      stopSequences: ['STOP'],
    };
    expect(empty).toBeDefined();
    expect(full.temperature).toBe(0.7);
  });

  test('TYPE-3: ProviderResult carries content, model, and usage', () => {
    const result: ProviderResult<string> = {
      content: 'Generated text',
      model: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
      usage: { inputTokens: 100, outputTokens: 50, latencyMs: 1200 },
    };
    expect(result.content).toBe('Generated text');
    expect(result.model.vendor).toBe('anthropic');
    expect(result.usage.inputTokens).toBe(100);
  });

  test('TYPE-4: ProviderUsage has required numeric fields', () => {
    const usage: ProviderUsage = {
      inputTokens: 500,
      outputTokens: 200,
      latencyMs: 800,
    };
    expect(usage.inputTokens).toBeGreaterThanOrEqual(0);
    expect(usage.outputTokens).toBeGreaterThanOrEqual(0);
    expect(usage.latencyMs).toBeGreaterThanOrEqual(0);
  });

  test('TYPE-5: ProviderErrorCategory union covers all categories', () => {
    const categories: ProviderErrorCategory[] = [
      'RATE_LIMIT',
      'AUTH',
      'NETWORK',
      'INVALID_RESPONSE',
      'INTERNAL',
    ];
    expect(categories).toHaveLength(5);
  });
});

describe('ProviderError', () => {
  test('ERR-1: ProviderError is an instance of Error', () => {
    const err = new ProviderError('rate limited', 'RATE_LIMIT');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(ProviderError);
  });

  test('ERR-2: ProviderError carries category and message', () => {
    const err = new ProviderError('auth failed', 'AUTH');
    expect(err.message).toBe('auth failed');
    expect(err.category).toBe('AUTH');
    expect(err.name).toBe('ProviderError');
  });

  test('ERR-3: ProviderError retryable defaults to false', () => {
    const err = new ProviderError('network error', 'NETWORK');
    expect(err.retryable).toBe(false);
  });

  test('ERR-4: ProviderError accepts retryable flag', () => {
    const err = new ProviderError('rate limited', 'RATE_LIMIT', {
      retryable: true,
    });
    expect(err.retryable).toBe(true);
  });

  test('ERR-5: ProviderError accepts provider ref', () => {
    const ref = { vendor: 'openai', name: 'gpt-4' };
    const err = new ProviderError('failed', 'INTERNAL', { provider: ref });
    expect(err.provider).toEqual(ref);
  });

  test('ERR-6: ProviderError accepts cause for vendor error chain', () => {
    const cause = new Error('vendor SDK: connection reset');
    const err = new ProviderError('wrapped', 'NETWORK', { cause });
    expect(err.cause).toBe(cause);
  });

  test('ERR-7: ProviderError has stack trace', () => {
    const err = new ProviderError('test', 'INTERNAL');
    expect(err.stack).toBeDefined();
    expect(err.stack).toContain('ProviderError');
  });
});

describe('ModelProvider Interface — Structural', () => {
  test('TYPE-6: Mock provider satisfies ModelProvider interface', async () => {
    const mockProvider: ModelProvider = {
      generate: async (_prompt, _config) => ({
        content: 'mock response',
        model: { vendor: 'test', name: 'mock-model' },
        usage: { inputTokens: 10, outputTokens: 5, latencyMs: 100 },
      }),
    };

    const result = await mockProvider.generate(
      {
        system: 'test',
        user: 'test',
        metadata: { templateId: 'test', templateVersion: '1.0.0', artifactType: 'plan' },
      },
      {},
    );
    expect(result.content).toBe('mock response');
  });

  test('TYPE-7: ModelProvider.generate throws ProviderError on failure', async () => {
    const failingProvider: ModelProvider = {
      generate: async () => {
        throw new ProviderError('unavailable', 'NETWORK', { retryable: true });
      },
    };

    await expect(
      failingProvider.generate(
        {
          system: 'test',
          user: 'test',
          metadata: { templateId: 'test', templateVersion: '1.0.0', artifactType: 'plan' },
        },
        {},
      ),
    ).rejects.toThrow(ProviderError);
  });
});
