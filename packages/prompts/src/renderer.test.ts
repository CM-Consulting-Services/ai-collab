import { describe, test, expect } from 'vitest';
import { renderPrompt } from './renderer.js';
import type { PromptTemplate, PromptContext } from './types.js';

// ============================================================================
// Test fixtures — minimal mock templates and context
// ============================================================================

function mockContext(): PromptContext {
  return {
    session: { sessionId: 'session-001', state: 'open' },
    artifacts: [],
    workspace: {
      files: [{ path: 'src/main.ts', content: 'console.log("hello")', redacted: false }],
      problemDescription: 'Fix the timeout issue',
    },
  };
}

function mockTemplate(overrides?: Partial<PromptTemplate>): PromptTemplate {
  return {
    id: 'test-v1',
    version: '1.0.0',
    artifactType: 'plan',
    system: 'You are a planning assistant.',
    user: (ctx) => `Create a plan for: ${ctx.workspace.problemDescription}`,
    outputSchema: { name: 'TestSchema', fields: [], constraints: [] },
    ...overrides,
  };
}

// ============================================================================
// Core rendering tests
// ============================================================================

describe('renderPrompt()', () => {
  test('produces RenderedPrompt with system, user, and metadata', () => {
    const template = mockTemplate();
    const context = mockContext();
    const result = renderPrompt(template, context);

    expect(result.system).toBe('You are a planning assistant.');
    expect(result.user).toContain('Fix the timeout issue');
    expect(result.metadata.templateId).toBe('test-v1');
    expect(result.metadata.templateVersion).toBe('1.0.0');
    expect(result.metadata.artifactType).toBe('plan');
  });

  test('passes complete context to template user function', () => {
    let receivedContext: PromptContext | undefined;
    const template = mockTemplate({
      user: (ctx) => {
        receivedContext = ctx;
        return 'rendered user message';
      },
    });
    const context = mockContext();

    renderPrompt(template, context);

    expect(receivedContext).toBe(context);
    expect(receivedContext?.session.sessionId).toBe('session-001');
    expect(receivedContext?.workspace.files.length).toBe(1);
  });

  test('throws when system message is empty', () => {
    const template = mockTemplate({ system: '' });
    const context = mockContext();

    expect(() => renderPrompt(template, context)).toThrow(
      'renderPrompt: system message is empty'
    );
  });

  test('throws when system message is whitespace only', () => {
    const template = mockTemplate({ system: '   \n\t  ' });
    const context = mockContext();

    expect(() => renderPrompt(template, context)).toThrow(
      'renderPrompt: system message is empty'
    );
  });

  test('throws when user message is empty', () => {
    const template = mockTemplate({
      user: () => '',
    });
    const context = mockContext();

    expect(() => renderPrompt(template, context)).toThrow(
      'renderPrompt: user message is empty'
    );
  });

  test('throws when user function returns whitespace only', () => {
    const template = mockTemplate({
      user: () => '  \n  ',
    });
    const context = mockContext();

    expect(() => renderPrompt(template, context)).toThrow(
      'renderPrompt: user message is empty'
    );
  });
});

// ============================================================================
// Artifact type coverage — verify renderer works for all 4 types
// ============================================================================

describe('renderPrompt() artifact type coverage', () => {
  const artifactTypes = ['plan', 'critique', 'decision', 'patch'] as const;

  for (const artifactType of artifactTypes) {
    test(`renders for artifactType="${artifactType}"`, () => {
      const template = mockTemplate({
        id: `${artifactType}-v1`,
        artifactType,
        system: `You are a ${artifactType} assistant.`,
        user: (ctx) => `Generate ${artifactType} for: ${ctx.workspace.problemDescription}`,
      });
      const context = mockContext();

      const result = renderPrompt(template, context);

      expect(result.system).toContain(artifactType);
      expect(result.user).toContain(artifactType);
      expect(result.metadata.artifactType).toBe(artifactType);
    });
  }
});

// ============================================================================
// Metadata accuracy tests
// ============================================================================

describe('renderPrompt() metadata', () => {
  test('metadata templateId matches template id', () => {
    const template = mockTemplate({ id: 'custom-plan-v2' });
    const result = renderPrompt(template, mockContext());
    expect(result.metadata.templateId).toBe('custom-plan-v2');
  });

  test('metadata templateVersion matches template version', () => {
    const template = mockTemplate({ version: '2.1.0' });
    const result = renderPrompt(template, mockContext());
    expect(result.metadata.templateVersion).toBe('2.1.0');
  });
});
