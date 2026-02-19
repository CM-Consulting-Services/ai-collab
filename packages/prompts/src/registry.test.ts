import { describe, test, expect } from 'vitest';
import { PromptRegistry } from './registry.js';
import type { PromptTemplate } from './types.js';

// ============================================================================
// Test fixtures
// ============================================================================

function mockTemplate(overrides?: Partial<PromptTemplate>): PromptTemplate {
  return {
    id: 'test-v1',
    version: '1.0.0',
    artifactType: 'plan',
    system: 'System prompt.',
    user: () => 'User prompt.',
    outputSchema: { name: 'Test', fields: [], constraints: [] },
    ...overrides,
  };
}

// ============================================================================
// Registration tests
// ============================================================================

describe('PromptRegistry.register()', () => {
  test('registers a template successfully', () => {
    const registry = new PromptRegistry();
    const template = mockTemplate();

    // Should not throw
    registry.register(template);

    const resolved = registry.resolve('plan', '1.0.0');
    expect(resolved).toBe(template);
  });

  test('rejects duplicate (artifactType, version) registration', () => {
    const registry = new PromptRegistry();
    const template1 = mockTemplate({ id: 'plan-a' });
    const template2 = mockTemplate({ id: 'plan-b' }); // same artifactType + version

    registry.register(template1);

    expect(() => registry.register(template2)).toThrow(
      'PromptRegistry: duplicate template'
    );
  });

  test('allows same version for different artifact types', () => {
    const registry = new PromptRegistry();
    const planTemplate = mockTemplate({ artifactType: 'plan' });
    const critiqueTemplate = mockTemplate({
      id: 'critique-v1',
      artifactType: 'critique',
    });

    registry.register(planTemplate);
    registry.register(critiqueTemplate);

    expect(registry.resolve('plan', '1.0.0')).toBe(planTemplate);
    expect(registry.resolve('critique', '1.0.0')).toBe(critiqueTemplate);
  });
});

// ============================================================================
// Resolve tests — specific version
// ============================================================================

describe('PromptRegistry.resolve() with specific version', () => {
  test('resolves exact version match', () => {
    const registry = new PromptRegistry();
    const v1 = mockTemplate({ version: '1.0.0', id: 'plan-v1' });
    const v2 = mockTemplate({ version: '2.0.0', id: 'plan-v2' });

    registry.register(v1);
    registry.register(v2);

    expect(registry.resolve('plan', '1.0.0')).toBe(v1);
    expect(registry.resolve('plan', '2.0.0')).toBe(v2);
  });

  test('throws for non-existent version', () => {
    const registry = new PromptRegistry();
    registry.register(mockTemplate({ version: '1.0.0' }));

    expect(() => registry.resolve('plan', '9.9.9')).toThrow(
      'PromptRegistry: no template found'
    );
  });
});

// ============================================================================
// Resolve tests — latest version (no version specified)
// ============================================================================

describe('PromptRegistry.resolve() latest version', () => {
  test('returns highest semver when no version specified', () => {
    const registry = new PromptRegistry();
    const v1 = mockTemplate({ version: '1.0.0', id: 'plan-v1' });
    const v2 = mockTemplate({ version: '2.0.0', id: 'plan-v2' });
    const v1_1 = mockTemplate({ version: '1.1.0', id: 'plan-v1.1' });

    // Register in non-sorted order to verify sort behavior
    registry.register(v1_1);
    registry.register(v1);
    registry.register(v2);

    const latest = registry.resolve('plan');
    expect(latest).toBe(v2);
  });

  test('returns the only template when single version exists', () => {
    const registry = new PromptRegistry();
    const template = mockTemplate();

    registry.register(template);

    expect(registry.resolve('plan')).toBe(template);
  });

  test('throws for artifact type with no templates', () => {
    const registry = new PromptRegistry();
    registry.register(mockTemplate({ artifactType: 'plan' }));

    expect(() => registry.resolve('critique')).toThrow(
      'PromptRegistry: no template found'
    );
  });

  test('throws for completely empty registry', () => {
    const registry = new PromptRegistry();

    expect(() => registry.resolve('plan')).toThrow(
      'PromptRegistry: no template found'
    );
  });
});

// ============================================================================
// registeredTypes tests
// ============================================================================

describe('PromptRegistry.registeredTypes()', () => {
  test('returns all registered artifact types', () => {
    const registry = new PromptRegistry();
    registry.register(mockTemplate({ artifactType: 'plan' }));
    registry.register(mockTemplate({ id: 'c-v1', artifactType: 'critique' }));

    const types = registry.registeredTypes();
    expect(types).toContain('plan');
    expect(types).toContain('critique');
    expect(types.length).toBe(2);
  });

  test('returns empty array for empty registry', () => {
    const registry = new PromptRegistry();
    expect(registry.registeredTypes()).toEqual([]);
  });
});
