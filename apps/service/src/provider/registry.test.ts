// apps/service/src/provider/registry.test.ts
import { describe, test, expect, beforeEach } from 'vitest';
import { ProviderRegistry, ProviderRegistryError } from './registry.js';
import type { ModelProvider } from './types.js';

function createMockProvider(name: string): ModelProvider {
  return {
    generate: async () => ({
      content: `response from ${name}`,
      model: { vendor: 'test', name },
      usage: { inputTokens: 10, outputTokens: 5, latencyMs: 100 },
    }),
  };
}

describe('ProviderRegistry', () => {
  let registry: ProviderRegistry;

  beforeEach(() => {
    registry = new ProviderRegistry();
  });

  // ========================================================================
  // Registration
  // ========================================================================

  test('REG-1: register and retrieve a provider', () => {
    const provider = createMockProvider('claude-sonnet');
    registry.register({ vendor: 'anthropic', name: 'claude-sonnet' }, provider);

    const found = registry.getProvider({ vendor: 'anthropic', name: 'claude-sonnet' });
    expect(found).toBe(provider);
  });

  test('REG-2: register multiple providers from different vendors', () => {
    const anthropic = createMockProvider('claude-sonnet');
    const openai = createMockProvider('gpt-4');

    registry.register({ vendor: 'anthropic', name: 'claude-sonnet' }, anthropic);
    registry.register({ vendor: 'openai', name: 'gpt-4' }, openai);

    expect(registry.getProvider({ vendor: 'anthropic', name: 'claude-sonnet' })).toBe(anthropic);
    expect(registry.getProvider({ vendor: 'openai', name: 'gpt-4' })).toBe(openai);
    expect(registry.size).toBe(2);
  });

  // ========================================================================
  // getProvider — safe lookup (returns undefined)
  // ========================================================================

  test('REG-3: getProvider returns undefined for unregistered ref', () => {
    const result = registry.getProvider({ vendor: 'unknown', name: 'model' });
    expect(result).toBeUndefined();
  });

  test('REG-4: getProvider returns undefined for wrong name with correct vendor', () => {
    registry.register(
      { vendor: 'anthropic', name: 'claude-sonnet' },
      createMockProvider('claude-sonnet'),
    );

    const result = registry.getProvider({ vendor: 'anthropic', name: 'claude-opus' });
    expect(result).toBeUndefined();
  });

  // ========================================================================
  // Duplicate rejection
  // ========================================================================

  test('REG-5: register throws on duplicate ref', () => {
    const ref = { vendor: 'anthropic', name: 'claude-sonnet' };
    registry.register(ref, createMockProvider('first'));

    expect(() => {
      registry.register(ref, createMockProvider('second'));
    }).toThrow('Provider already registered for anthropic/claude-sonnet');
  });

  // ========================================================================
  // Vendor enumeration
  // ========================================================================

  test('REG-6: getVendors returns all registered vendor names', () => {
    registry.register(
      { vendor: 'anthropic', name: 'claude-sonnet' },
      createMockProvider('claude-sonnet'),
    );
    registry.register(
      { vendor: 'openai', name: 'gpt-4' },
      createMockProvider('gpt-4'),
    );

    const vendors = registry.getVendors();
    expect(vendors).toContain('anthropic');
    expect(vendors).toContain('openai');
    expect(vendors).toHaveLength(2);
  });

  test('REG-7: getVendors returns empty array when no providers registered', () => {
    expect(registry.getVendors()).toEqual([]);
  });

  // ========================================================================
  // Size
  // ========================================================================

  test('REG-8: size returns count of registered providers', () => {
    expect(registry.size).toBe(0);
    registry.register({ vendor: 'a', name: 'b' }, createMockProvider('b'));
    expect(registry.size).toBe(1);
  });

  // ========================================================================
  // Key semantics
  // ========================================================================

  test('REG-9: version field in ModelRef does not affect lookup key', () => {
    const provider = createMockProvider('claude-sonnet');
    registry.register(
      { vendor: 'anthropic', name: 'claude-sonnet', version: '20250514' },
      provider,
    );

    // Lookup without version should find the provider
    const found = registry.getProvider({ vendor: 'anthropic', name: 'claude-sonnet' });
    expect(found).toBe(provider);
  });

  test('REG-10: same vendor, different models are distinct entries', () => {
    const sonnet = createMockProvider('claude-sonnet');
    const opus = createMockProvider('claude-opus');

    registry.register({ vendor: 'anthropic', name: 'claude-sonnet' }, sonnet);
    registry.register({ vendor: 'anthropic', name: 'claude-opus' }, opus);

    expect(registry.getProvider({ vendor: 'anthropic', name: 'claude-sonnet' })).toBe(sonnet);
    expect(registry.getProvider({ vendor: 'anthropic', name: 'claude-opus' })).toBe(opus);
    expect(registry.size).toBe(2);
    // Only one vendor despite two models
    expect(registry.getVendors()).toEqual(['anthropic']);
  });

  test('REG-11: registered provider is callable', async () => {
    const provider = createMockProvider('test-model');
    registry.register({ vendor: 'test', name: 'test-model' }, provider);

    const found = registry.getProvider({ vendor: 'test', name: 'test-model' });
    expect(found).toBeDefined();

    const result = await found!.generate(
      {
        system: 'sys',
        user: 'usr',
        metadata: { templateId: 't', templateVersion: '1.0.0', artifactType: 'plan' },
      },
      {},
    );
    expect(result.content).toBe('response from test-model');
  });

  // ========================================================================
  // requireProvider — assertive lookup (throws ProviderRegistryError)
  // ========================================================================

  test('REG-12: requireProvider returns provider when registered', () => {
    const provider = createMockProvider('claude-sonnet');
    registry.register({ vendor: 'anthropic', name: 'claude-sonnet' }, provider);

    const found = registry.requireProvider({ vendor: 'anthropic', name: 'claude-sonnet' });
    expect(found).toBe(provider);
  });

  test('REG-13: requireProvider throws ProviderRegistryError for unregistered ref', () => {
    const ref = { vendor: 'unknown', name: 'model' };

    expect(() => registry.requireProvider(ref)).toThrow(ProviderRegistryError);
    expect(() => registry.requireProvider(ref)).toThrow(
      'No provider registered for unknown/model',
    );
  });

  test('REG-14: ProviderRegistryError is instanceof Error', () => {
    const ref = { vendor: 'unknown', name: 'model' };
    try {
      registry.requireProvider(ref);
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(Error);
      expect(err).toBeInstanceOf(ProviderRegistryError);
      expect((err as ProviderRegistryError).ref).toEqual(ref);
      expect((err as ProviderRegistryError).name).toBe('ProviderRegistryError');
    }
  });

  test('REG-15: requireProvider throws for wrong name with correct vendor', () => {
    registry.register(
      { vendor: 'anthropic', name: 'claude-sonnet' },
      createMockProvider('claude-sonnet'),
    );

    expect(() =>
      registry.requireProvider({ vendor: 'anthropic', name: 'claude-opus' }),
    ).toThrow(ProviderRegistryError);
  });
});
