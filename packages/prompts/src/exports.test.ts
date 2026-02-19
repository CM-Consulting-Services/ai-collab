import { describe, test, expect } from 'vitest';

/**
 * Consumer smoke test — verifies all public API is accessible via barrel import.
 * This test ensures that 7.3.3 barrel exports are correctly configured.
 * All template and utility exports from 7.2.x are verified (UF-1: 7.2.x confirmed).
 */
describe('package exports', () => {
  test('core functions are importable', async () => {
    const mod = await import('./index.js');

    // Functions should exist
    expect(typeof mod.describeSchema).toBe('function');
    expect(typeof mod.renderPrompt).toBe('function');
    expect(typeof mod.sanitizeContext).toBe('function');

    // Class should exist
    expect(typeof mod.PromptRegistry).toBe('function');
  });

  test('template exports are accessible', async () => {
    const mod = await import('./index.js');

    // All 4 artifact templates from 7.2.x
    expect(mod.planTemplate).toBeDefined();
    expect(mod.planTemplate.artifactType).toBe('plan');
    expect(mod.critiqueTemplate).toBeDefined();
    expect(mod.critiqueTemplate.artifactType).toBe('critique');
    expect(mod.decisionTemplate).toBeDefined();
    expect(mod.decisionTemplate.artifactType).toBe('decision');
    expect(mod.patchTemplate).toBeDefined();
    expect(mod.patchTemplate.artifactType).toBe('patch');
  });

  test('hardening and shared utility exports are accessible', async () => {
    const mod = await import('./index.js');

    // Hardening exports from 7.2.x
    expect(mod.HARDENING_CLAUSES).toBeDefined();
    expect(Array.isArray(mod.HARDENING_CLAUSES)).toBe(true);
    expect(typeof mod.formatHardeningClauses).toBe('function');

    // Shared utility exports from 7.2.x
    expect(typeof mod.truncateContent).toBe('function');
    expect(typeof mod.renderWorkspaceFiles).toBe('function');
    expect(typeof mod.renderArtifactBody).toBe('function');
  });

  test('PromptRegistry is constructable', async () => {
    const { PromptRegistry } = await import('./index.js');
    const registry = new PromptRegistry();
    expect(registry).toBeInstanceOf(PromptRegistry);
  });

  test('renderPrompt is callable with valid args', async () => {
    const { renderPrompt } = await import('./index.js');
    const template = {
      id: 'test-v1',
      version: '1.0.0',
      artifactType: 'plan' as const,
      system: 'System message.',
      user: () => 'User message.',
      outputSchema: { name: 'Test', fields: [], constraints: [] },
    };
    const context = {
      session: { sessionId: 's1', state: 'open' as const },
      artifacts: [],
      workspace: {
        files: [],
        problemDescription: 'test',
      },
    };

    const result = renderPrompt(template, context);
    expect(result.system).toBe('System message.');
    expect(result.user).toBe('User message.');
    expect(result.metadata.templateId).toBe('test-v1');
  });
});
