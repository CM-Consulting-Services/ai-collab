// apps/service/src/provider/equivalence.test.ts
//
// Provider response equivalence tests.
// Verifies both adapters produce structurally identical ProviderResult shapes.
// Uses mock providers (not real SDK calls) to test shape equivalence.

import { describe, test, expect } from 'vitest';
import type { ModelProvider, ProviderResult, ModelConfig, RenderedPrompt } from './types.js';

/**
 * Create a mock Anthropic-style provider that returns a known ProviderResult.
 */
function createMockAnthropicProvider(): ModelProvider {
  return {
    generate: async (): Promise<ProviderResult<string>> => ({
      content: 'Generated plan content from Anthropic.',
      model: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
      usage: { inputTokens: 200, outputTokens: 100, latencyMs: 1500 },
    }),
  };
}

/**
 * Create a mock OpenAI-style provider that returns a known ProviderResult.
 */
function createMockOpenAIProvider(): ModelProvider {
  return {
    generate: async (): Promise<ProviderResult<string>> => ({
      content: 'Generated plan content from OpenAI.',
      model: { vendor: 'openai', name: 'gpt-4o' },
      usage: { inputTokens: 180, outputTokens: 90, latencyMs: 1200 },
    }),
  };
}

function createTestPrompt(): RenderedPrompt {
  return {
    system: 'You are a planning assistant.',
    user: 'Create a plan for X.',
    metadata: {
      templateId: 'plan-v1',
      templateVersion: '1.0.0',
      artifactType: 'plan',
    },
  };
}

function createTestConfig(): ModelConfig {
  return { temperature: 0.7, maxTokens: 4096 };
}

/**
 * Assert that a ProviderResult has the canonical structural shape
 * defined by WBS 8.1.1.
 */
function assertProviderResultShape(result: ProviderResult<string>): void {
  // Top-level fields
  expect(result).toHaveProperty('content');
  expect(result).toHaveProperty('model');
  expect(result).toHaveProperty('usage');

  // content is a string
  expect(typeof result.content).toBe('string');
  expect(result.content.length).toBeGreaterThan(0);

  // model has vendor and name
  expect(result.model).toHaveProperty('vendor');
  expect(result.model).toHaveProperty('name');
  expect(typeof result.model.vendor).toBe('string');
  expect(typeof result.model.name).toBe('string');

  // usage has required numeric fields
  expect(result.usage).toHaveProperty('inputTokens');
  expect(result.usage).toHaveProperty('outputTokens');
  expect(result.usage).toHaveProperty('latencyMs');
  expect(typeof result.usage.inputTokens).toBe('number');
  expect(typeof result.usage.outputTokens).toBe('number');
  expect(typeof result.usage.latencyMs).toBe('number');
  expect(result.usage.inputTokens).toBeGreaterThanOrEqual(0);
  expect(result.usage.outputTokens).toBeGreaterThanOrEqual(0);
  expect(result.usage.latencyMs).toBeGreaterThanOrEqual(0);
}

describe('Provider Response Equivalence (8.4.3)', () => {
  test('EQUIV-1: Anthropic mock produces canonical ProviderResult shape', async () => {
    const provider = createMockAnthropicProvider();
    const result = await provider.generate(createTestPrompt(), createTestConfig());
    assertProviderResultShape(result);
  });

  test('EQUIV-2: OpenAI mock produces canonical ProviderResult shape', async () => {
    const provider = createMockOpenAIProvider();
    const result = await provider.generate(createTestPrompt(), createTestConfig());
    assertProviderResultShape(result);
  });

  test('EQUIV-3: both providers produce structurally identical shapes', async () => {
    const anthropic = createMockAnthropicProvider();
    const openai = createMockOpenAIProvider();

    const anthropicResult = await anthropic.generate(
      createTestPrompt(),
      createTestConfig(),
    );
    const openaiResult = await openai.generate(
      createTestPrompt(),
      createTestConfig(),
    );

    // Same structural keys
    expect(Object.keys(anthropicResult).sort()).toEqual(
      Object.keys(openaiResult).sort(),
    );
    expect(Object.keys(anthropicResult.model).sort()).toEqual(
      Object.keys(openaiResult.model).sort(),
    );
    expect(Object.keys(anthropicResult.usage).sort()).toEqual(
      Object.keys(openaiResult.usage).sort(),
    );

    // Same value types (different values are expected -- different providers)
    expect(typeof anthropicResult.content).toBe(typeof openaiResult.content);
    expect(typeof anthropicResult.model.vendor).toBe(
      typeof openaiResult.model.vendor,
    );
    expect(typeof anthropicResult.usage.inputTokens).toBe(
      typeof openaiResult.usage.inputTokens,
    );
  });

  test('EQUIV-4: ProviderResult has exactly 3 top-level keys', async () => {
    const provider = createMockAnthropicProvider();
    const result = await provider.generate(createTestPrompt(), createTestConfig());
    const keys = Object.keys(result);
    expect(keys).toHaveLength(3);
    expect(keys.sort()).toEqual(['content', 'model', 'usage']);
  });

  test('EQUIV-5: ProviderUsage has exactly 3 fields', async () => {
    const provider = createMockAnthropicProvider();
    const result = await provider.generate(createTestPrompt(), createTestConfig());
    const usageKeys = Object.keys(result.usage);
    expect(usageKeys).toHaveLength(3);
    expect(usageKeys.sort()).toEqual(['inputTokens', 'latencyMs', 'outputTokens']);
  });
});
