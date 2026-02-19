import { describe, test, expect } from 'vitest';
import type {
  FieldDescription,
  SchemaDescription,
  SessionContext,
  ArtifactContext,
  WorkspaceFile,
  WorkspaceContext,
  PromptContext,
  PromptTemplate
} from './types.js';

// Type compilation tests — these tests verify that the type definitions
// compile correctly and that conforming objects are accepted by the type system.
// If any type definition is broken, these tests fail at compile time.

describe('FieldDescription type', () => {
  test('accepts conforming object', () => {
    const field: FieldDescription = {
      path: 'problemSummary',
      type: 'string',
      required: true,
      constraints: ['min length: 1', 'must contain non-whitespace'],
    };
    expect(field.path).toBe('problemSummary');
    expect(field.required).toBe(true);
  });

  test('accepts optional description', () => {
    const field: FieldDescription = {
      path: 'tags',
      type: 'array of string',
      required: false,
      constraints: [],
      description: 'Optional tags for categorization',
    };
    expect(field.description).toBeDefined();
  });
});

describe('SchemaDescription type', () => {
  test('accepts conforming object with constraints', () => {
    const desc: SchemaDescription = {
      name: 'PlanArtifact',
      fields: [
        { path: 'artifactId', type: 'string (uuid)', required: true, constraints: ['uuid format'] },
        { path: 'problemSummary', type: 'string', required: true, constraints: ['min length: 1'] },
      ],
      constraints: ['supersedesVersion must be absent when version is 1'],
    };
    expect(desc.name).toBe('PlanArtifact');
    expect(desc.fields.length).toBe(2);
    expect(desc.constraints.length).toBe(1);
  });

  test('accepts empty constraints array', () => {
    const desc: SchemaDescription = {
      name: 'SimpleSchema',
      fields: [],
      constraints: [],
    };
    expect(desc.constraints.length).toBe(0);
  });

  test('constraints field exists and is required', () => {
    // This test ensures SchemaDescription.constraints is not optional.
    // If someone removes it, this test fails at compile time.
    const desc: SchemaDescription = {
      name: 'Test',
      fields: [],
      constraints: [],
    };
    const constraintsRef: readonly string[] = desc.constraints;
    expect(constraintsRef).toBeDefined();
  });
});

describe('SessionContext type', () => {
  test('accepts conforming object', () => {
    const session: SessionContext = {
      sessionId: 'session-123',
      state: 'open',
    };
    expect(session.state).toBe('open');
  });
});

describe('ArtifactContext type', () => {
  test('accepts conforming object', () => {
    const artifact: ArtifactContext = {
      artifactId: '550e8400-e29b-41d4-a716-446655440000',
      artifactType: 'plan',
      version: 1,
      content: { problemSummary: 'Test problem' },
    };
    expect(artifact.artifactType).toBe('plan');
  });
});

describe('WorkspaceFile type', () => {
  test('accepts conforming object with redaction metadata', () => {
    const file: WorkspaceFile = {
      path: 'src/main.ts',
      content: 'console.log("hello")',
      redacted: false,
    };
    expect(file.redacted).toBe(false);
  });

  test('accepts redacted file with language', () => {
    const file: WorkspaceFile = {
      path: '.env',
      content: 'API_KEY=<REDACTED>',
      redacted: true,
      language: 'dotenv',
    };
    expect(file.redacted).toBe(true);
    expect(file.language).toBe('dotenv');
  });
});

describe('WorkspaceContext type', () => {
  test('accepts structured file entries', () => {
    const workspace: WorkspaceContext = {
      files: [
        { path: 'src/main.ts', content: 'console.log("hello")', redacted: false },
        { path: '.env', content: 'KEY=<REDACTED>', redacted: true },
      ],
      problemDescription: 'Fix the timeout issue',
    };
    expect(workspace.files.length).toBe(2);
    expect(workspace.files[0].redacted).toBe(false);
    expect(workspace.files[1].redacted).toBe(true);
  });

  test('accepts with optional constraints', () => {
    const workspace: WorkspaceContext = {
      files: [],
      problemDescription: 'Task description',
      constraints: ['Must not modify public API', 'Keep backward compatible'],
    };
    expect(workspace.constraints?.length).toBe(2);
  });
});

describe('PromptContext type', () => {
  test('accepts conforming object with structured workspace files', () => {
    const context: PromptContext = {
      session: { sessionId: 'session-123', state: 'open' },
      artifacts: [
        {
          artifactId: '550e8400-e29b-41d4-a716-446655440000',
          artifactType: 'plan',
          version: 1,
          content: { problemSummary: 'Test' },
        },
      ],
      workspace: {
        files: [
          { path: 'src/main.ts', content: 'code here', redacted: false },
        ],
        problemDescription: 'Fix the bug',
      },
    };
    expect(context.workspace.files[0].redacted).toBe(false);
    expect(context.artifacts.length).toBe(1);
  });

  test('accepts empty artifacts array', () => {
    const context: PromptContext = {
      session: { sessionId: 'session-456', state: 'open' },
      artifacts: [],
      workspace: {
        files: [],
        problemDescription: 'New task',
      },
    };
    expect(context.artifacts.length).toBe(0);
  });
});

describe('PromptTemplate type', () => {
  test('accepts conforming object', () => {
    const template: PromptTemplate = {
      id: 'plan-v1',
      version: '1.0.0',
      artifactType: 'plan',
      system: 'You are a planning assistant.',
      user: (context) => `Create a plan for: ${context.workspace.problemDescription}`,
      outputSchema: {
        name: 'PlanArtifact',
        fields: [
          { path: 'problemSummary', type: 'string', required: true, constraints: [] },
        ],
        constraints: [],
      },
    };
    expect(template.id).toBe('plan-v1');
    expect(typeof template.user).toBe('function');
  });

  test('user function receives PromptContext and returns string', () => {
    const template: PromptTemplate = {
      id: 'critique-v1',
      version: '1.0.0',
      artifactType: 'critique',
      system: 'You are a critic.',
      user: (context) => {
        const targetArtifact = context.artifacts[0];
        return `Critique this plan: ${JSON.stringify(targetArtifact?.content)}`;
      },
      outputSchema: {
        name: 'CritiqueArtifact',
        fields: [],
        constraints: [],
      },
    };
    const mockContext: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [{ artifactId: 'a1', artifactType: 'plan', version: 1, content: { summary: 'test' } }],
      workspace: {
        files: [{ path: 'src/main.ts', content: 'code', redacted: false }],
        problemDescription: 'test',
      },
    };
    const result = template.user(mockContext);
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });
});
