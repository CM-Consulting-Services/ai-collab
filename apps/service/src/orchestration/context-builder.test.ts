// apps/service/src/orchestration/context-builder.test.ts
import { describe, test, expect } from 'vitest';
import type { Artifact, UuidType } from '@ai-collab/protocol';
import type {
  PromptContext,
  WorkspaceFile,
  WorkspaceContext,
} from '@ai-collab/prompts';
import type {
  RepositoryResult,
  RepositoryError,
} from '../repository/index.js';
import type { SessionType } from '@ai-collab/protocol';
import {
  buildContext,
  toArtifactContext,
  enforceContextSize,
} from './context-builder.js';
import type {
  BuildContextDeps,
  BuildContextInput,
} from './context-builder.js';

// ============================================================================
// Test fixtures
// ============================================================================

function mockSession(overrides?: Partial<SessionType>): SessionType {
  return {
    sessionId: 'session-001' as UuidType,
    state: 'open',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as SessionType;
}

function mockArtifact(overrides?: Partial<Artifact>): Artifact {
  return {
    artifactId: 'artifact-001' as UuidType,
    artifactType: 'plan',
    version: 1,
    sessionId: 'session-001' as UuidType,
    createdAt: '2026-01-01T00:00:00.000Z',
    model: { vendor: 'anthropic', name: 'claude-sonnet' },
    tags: [],
    problemSummary: 'Test Plan',
    assumptions: [],
    unknowns: [],
    hypotheses: [
      {
        id: 'hyp-1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test',
          expectedIfTrue: 'True result',
          expectedIfFalse: 'False result',
        },
      },
    ],
    steps: [],
    ...overrides,
  } as unknown as Artifact;
}

function mockWorkspace(
  files?: WorkspaceFile[],
  problem?: string,
  constraints?: readonly string[],
): WorkspaceContext {
  return {
    files: files ?? [
      { path: 'src/main.ts', content: 'console.log("hello")', redacted: false },
    ],
    problemDescription: problem ?? 'Implement feature X',
    constraints,
  };
}

function mockDeps(overrides?: {
  session?: SessionType | null;
  sessionError?: RepositoryError;
  artifacts?: Artifact[];
  artifactsError?: RepositoryError;
}): BuildContextDeps {
  const sessionRepository = {
    create: async () =>
      ({ ok: true, data: mockSession() }) as RepositoryResult<SessionType>,
    findById: async (): Promise<RepositoryResult<SessionType>> => {
      if (overrides?.sessionError) {
        return { ok: false, error: overrides.sessionError };
      }
      return { ok: true, data: overrides?.session ?? mockSession() };
    },
    save: async () =>
      ({ ok: true, data: mockSession() }) as RepositoryResult<SessionType>,
  };

  const artifactRepository = {
    create: async () =>
      ({ ok: true, data: mockArtifact() }) as RepositoryResult<Artifact>,
    findById: async () =>
      ({ ok: true, data: mockArtifact() }) as RepositoryResult<Artifact>,
    findBySessionId: async (): Promise<RepositoryResult<Artifact[]>> => {
      if (overrides?.artifactsError) {
        return { ok: false, error: overrides.artifactsError };
      }
      return { ok: true, data: overrides?.artifacts ?? [] };
    },
    exists: async () => true,
    findAllVersions: async () => [],
  };

  return { sessionRepository, artifactRepository };
}

function mockInput(overrides?: Partial<BuildContextInput>): BuildContextInput {
  return {
    sessionId: 'session-001' as UuidType,
    workspace: mockWorkspace(),
    ...overrides,
  };
}

// ============================================================================
// toArtifactContext (explicit projection per artifact type)
// ============================================================================

describe('toArtifactContext() explicit field whitelists', () => {
  test('CB-PROJ-1: projects artifactId, artifactType, version', () => {
    const artifact = mockArtifact({
      artifactId: 'art-123' as UuidType,
      artifactType: 'plan',
      version: 3,
    });
    const ctx = toArtifactContext(artifact);

    expect(ctx.artifactId).toBe('art-123');
    expect(ctx.artifactType).toBe('plan');
    expect(ctx.version).toBe(3);
  });

  test('CB-PROJ-2: Plan artifact whitelists problemSummary, assumptions, unknowns, hypotheses, steps', () => {
    const artifact = mockArtifact();
    const ctx = toArtifactContext(artifact);

    // Common fields should NOT be in content
    expect(ctx.content).not.toHaveProperty('artifactId');
    expect(ctx.content).not.toHaveProperty('sessionId');
    expect(ctx.content).not.toHaveProperty('createdAt');
    expect(ctx.content).not.toHaveProperty('version');
    expect(ctx.content).not.toHaveProperty('artifactType');
    expect(ctx.content).not.toHaveProperty('model');

    // Whitelisted fields for Plan
    expect(ctx.content).toHaveProperty('problemSummary');
    expect(ctx.content).toHaveProperty('assumptions');
    expect(ctx.content).toHaveProperty('unknowns');
    expect(ctx.content).toHaveProperty('hypotheses');
    expect(ctx.content).toHaveProperty('steps');
  });

  test('CB-PROJ-EXPLICIT-1: Critique artifact whitelists target, summary, findings', () => {
    const artifact = mockArtifact({
      artifactType: 'critique',
      target: { artifactId: 'art-1' as UuidType, version: 1 },
      summary: 'Test critique',
      findings: [
        {
          id: 'f-1',
          category: 'gap',
          statement: 'Test finding',
          severity: 'high',
        },
      ],
    });
    const ctx = toArtifactContext(artifact);

    expect(ctx.content).toHaveProperty('target');
    expect(ctx.content).toHaveProperty('summary');
    expect(ctx.content).toHaveProperty('findings');
    expect(ctx.content).not.toHaveProperty('problemSummary');
    expect(ctx.content).not.toHaveProperty('hypotheses');
  });

  test('CB-PROJ-EXPLICIT-2: Decision artifact whitelists decision, rationale, considered, closesSession', () => {
    const artifact = mockArtifact({
      artifactType: 'decision',
      decision: 'Test decision',
      rationale: 'Test rationale',
      considered: [{ artifactId: 'art-1' as UuidType, version: 1 }],
      closesSession: false,
    });
    const ctx = toArtifactContext(artifact);

    expect(ctx.content).toHaveProperty('decision');
    expect(ctx.content).toHaveProperty('rationale');
    expect(ctx.content).toHaveProperty('considered');
    expect(ctx.content).toHaveProperty('closesSession');
    expect(ctx.content).not.toHaveProperty('findings');
  });

  test('CB-PROJ-EXPLICIT-3: Patch artifact whitelists appliesTo, summary, targetFiles', () => {
    const artifact = mockArtifact({
      artifactType: 'patch',
      appliesTo: { artifactId: 'art-1' as UuidType, version: 1 },
      summary: 'Test patch',
      targetFiles: [],
    });
    const ctx = toArtifactContext(artifact);

    expect(ctx.content).toHaveProperty('appliesTo');
    expect(ctx.content).toHaveProperty('summary');
    expect(ctx.content).toHaveProperty('targetFiles');
    expect(ctx.content).not.toHaveProperty('decision');
  });
});

// ============================================================================
// buildContext() — assembly
// ============================================================================

describe('buildContext() assembly', () => {
  test('CB-1: assembles session from repository', async () => {
    const session = mockSession({
      sessionId: 'sess-42' as UuidType,
      state: 'open',
    });
    const deps = mockDeps({ session });
    const input = mockInput({ sessionId: 'sess-42' as UuidType });

    const result = await buildContext(input, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.session.sessionId).toBe('sess-42');
      expect(result.data.session.state).toBe('open');
    }
  });

  test('CB-2: assembles artifacts from repository', async () => {
    const artifacts = [
      mockArtifact({
        artifactId: 'art-1' as UuidType,
        artifactType: 'plan',
        version: 1,
      }),
      mockArtifact({
        artifactId: 'art-2' as UuidType,
        artifactType: 'critique',
        version: 1,
        target: { artifactId: 'art-1' as UuidType, version: 1 },
        summary: 'Test critique',
        findings: [
          {
            id: 'f-1',
            category: 'gap',
            statement: 'Test finding',
            severity: 'high',
          },
        ],
      }),
    ];
    const deps = mockDeps({ artifacts });
    const input = mockInput();

    const result = await buildContext(input, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifacts).toHaveLength(2);
      expect(result.data.artifacts[0].artifactId).toBe('art-1');
      expect(result.data.artifacts[1].artifactId).toBe('art-2');
    }
  });

  test('CB-3: returns valid PromptContext shape', async () => {
    const deps = mockDeps();
    const input = mockInput();

    const result = await buildContext(input, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toHaveProperty('session');
      expect(result.data).toHaveProperty('artifacts');
      expect(result.data).toHaveProperty('workspace');
      expect(result.data.workspace).toHaveProperty('files');
      expect(result.data.workspace).toHaveProperty('problemDescription');
    }
  });

  test('CB-4: applies redaction to workspace files', async () => {
    const filesWithSecret: WorkspaceFile[] = [
      {
        path: '.env',
        content: 'API_KEY=sk-ant-api03-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
        redacted: false,
      },
    ];
    const deps = mockDeps();
    const input = mockInput({ workspace: mockWorkspace(filesWithSecret) });

    const result = await buildContext(input, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.workspace.files[0].content).toContain('[REDACTED]');
      expect(result.data.workspace.files[0].content).not.toContain(
        'sk-ant-api03',
      );
      expect(result.data.workspace.files[0].redacted).toBe(true);
    }
  });

  test('CB-5: handles empty artifacts array', async () => {
    const deps = mockDeps({ artifacts: [] });
    const input = mockInput();

    const result = await buildContext(input, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifacts).toEqual([]);
    }
  });

  test('CB-6: preserves problemDescription and constraints', async () => {
    const deps = mockDeps();
    const input = mockInput({
      workspace: mockWorkspace(undefined, 'Fix the login bug', [
        'Must be backwards compatible',
      ]),
    });

    const result = await buildContext(input, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.workspace.problemDescription).toBe('Fix the login bug');
      expect(result.data.workspace.constraints).toEqual([
        'Must be backwards compatible',
      ]);
    }
  });
});

// ============================================================================
// buildContext() — error handling
// ============================================================================

describe('buildContext() error handling', () => {
  test('CB-ERR-1: returns NOT_FOUND when session does not exist', async () => {
    const deps = mockDeps({
      sessionError: { code: 'NOT_FOUND', message: 'Session not found' },
    });
    const input = mockInput({ sessionId: 'nonexistent' as UuidType });

    const result = await buildContext(input, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('NOT_FOUND');
    }
  });

  test('CB-ERR-2: returns error when artifact repository fails', async () => {
    const deps = mockDeps({
      artifactsError: {
        code: 'NOT_FOUND',
        message: 'Artifacts not found',
      },
    });
    const input = mockInput();

    const result = await buildContext(input, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('NOT_FOUND');
    }
  });
});

// ============================================================================
// buildContext() — immutability
// ============================================================================

describe('buildContext() immutability', () => {
  test('CB-IMMUT-1: does not mutate input workspace files', async () => {
    const originalContent =
      'api_key = "realLongSecretValueAtLeast20CharsXXXXXXXXXX"';
    const files: WorkspaceFile[] = [
      { path: 'config.ts', content: originalContent, redacted: false },
    ];
    const deps = mockDeps();
    const input = mockInput({ workspace: mockWorkspace(files) });

    await buildContext(input, deps);

    expect(files[0].content).toBe(originalContent);
    expect(files[0].redacted).toBe(false);
  });
});

// ============================================================================
// enforceContextSize() — byte-based measurement
// ============================================================================

describe('enforceContextSize() byte-based measurement', () => {
  test('SIZE-BYTE-1: measures size in UTF-8 bytes, not character length', () => {
    // Multi-byte UTF-8 characters (emoji, CJK) take more bytes than chars
    const multiByte = '🔥🔥🔥'; // 3 chars, 12 bytes in UTF-8
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: {
        files: [{ path: 'emoji.txt', content: multiByte, redacted: true }],
        problemDescription: 'test',
      },
    };

    // Set byte budget that is less than actual byte size but more than char length
    const result = enforceContextSize(context, {
      maxWorkspaceBytes: 10, // Less than 12 bytes of emoji
    });

    // File should be truncated (not fit within 10 bytes)
    expect(result.workspace.files[0].content.length).toBeLessThan(
      multiByte.length,
    );
  });

  test('SIZE-BYTE-2: enforces total budget using serialized byte size', () => {
    const largeContent = 'x'.repeat(100_000);
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: {
        files: [{ path: 'big.ts', content: largeContent, redacted: true }],
        problemDescription: 'test',
      },
    };

    const result = enforceContextSize(context, {
      maxTotalBytes: 50_000,
      maxWorkspaceBytes: 80_000,
    });

    // Total serialized size should not exceed maxTotalBytes
    const totalBytes = Buffer.byteLength(JSON.stringify(result), 'utf-8');
    expect(totalBytes).toBeLessThanOrEqual(50_000 + 1000); // Small margin for overhead
  });
});

// ============================================================================
// enforceContextSize() — workspace field priority
// ============================================================================

describe('enforceContextSize() workspace field priority', () => {
  test('SIZE-PRIORITY-1: truncates constraints first, then problemDescription, then files', () => {
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: {
        files: [
          {
            path: 'code.ts',
            content: 'important code'.repeat(5000),
            redacted: true,
          },
        ],
        problemDescription: 'important problem'.repeat(1000),
        constraints: ['nice-to-have constraints'.repeat(500)],
      },
    };

    const result = enforceContextSize(context, {
      maxWorkspaceBytes: 20_000, // Tight budget
    });

    // Constraints should be omitted first
    expect(result.workspace.constraints).toBeUndefined();

    // Problem description should be truncated but present
    expect(result.workspace.problemDescription).toBeDefined();
    expect(result.workspace.problemDescription!.length).toBeLessThan(
      context.workspace.problemDescription!.length,
    );

    // Files should have some content
    expect(result.workspace.files.length).toBeGreaterThan(0);
  });

  test('SIZE-WS-FIELDS-1: includes all workspace fields in size measurement', () => {
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: {
        files: [
          {
            path: 'a.ts',
            content: 'x'.repeat(30_000),
            redacted: true,
          },
        ],
        problemDescription: 'y'.repeat(30_000),
        constraints: ['z'.repeat(30_000)],
      },
    };

    const result = enforceContextSize(context, {
      maxWorkspaceBytes: 50_000,
    });

    // Total workspace should not exceed budget (with small margin for JSON overhead)
    const workspaceBytes =
      result.workspace.files.reduce(
        (s, f) => s + Buffer.byteLength(f.content, 'utf-8'),
        0,
      ) +
      Buffer.byteLength(result.workspace.problemDescription || '', 'utf-8') +
      Buffer.byteLength(
        JSON.stringify(result.workspace.constraints || []),
        'utf-8',
      );

    expect(workspaceBytes).toBeLessThanOrEqual(50_100); // Small margin for JSON overhead
  });
});

// ============================================================================
// enforceContextSize() — artifact shape preservation
// ============================================================================

describe('enforceContextSize() artifact shape preservation', () => {
  test('SIZE-ARTIFACT-SHAPE-1: truncates artifact fields without wrapper keys', () => {
    const artifact: Artifact = mockArtifact({
      problemSummary: 'x'.repeat(50_000),
      assumptions: ['y'.repeat(50_000)],
    });
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [toArtifactContext(artifact)],
      workspace: {
        files: [],
        problemDescription: 'test',
      },
    };

    const result = enforceContextSize(context, {
      maxArtifactBytes: 10_000,
    });

    expect(result.artifacts).toHaveLength(1);
    // Artifact content should still have 'problemSummary' and 'assumptions' keys (shape preserved)
    expect(result.artifacts[0].content).toHaveProperty('problemSummary');
    expect(result.artifacts[0].content).toHaveProperty('assumptions');
    // Should NOT have a wrapper key like '_truncated'
    expect(result.artifacts[0].content).not.toHaveProperty('_truncated');
  });
});

// ============================================================================
// enforceContextSize() — session preservation
// ============================================================================

describe('enforceContextSize() session preservation', () => {
  test('SIZE-3: session metadata always preserved even when total exceeded', () => {
    const context: PromptContext = {
      session: { sessionId: 'important-session', state: 'open' },
      artifacts: [],
      workspace: {
        files: [
          {
            path: 'huge.ts',
            content: 'x'.repeat(500_000),
            redacted: true,
          },
        ],
        problemDescription: 'test',
      },
    };

    const result = enforceContextSize(context, {
      maxTotalBytes: 10_000,
      maxWorkspaceBytes: 10_000,
    });

    // Session must always be preserved
    expect(result.session.sessionId).toBe('important-session');
    expect(result.session.state).toBe('open');
  });
});

// ============================================================================
// enforceContextSize() — priority ordering
// ============================================================================

describe('enforceContextSize() priority ordering', () => {
  test('SIZE-4: workspace truncated before artifacts', () => {
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [
        {
          artifactId: 'art-1' as UuidType,
          artifactType: 'plan',
          version: 1,
          content: { title: 'Important plan data' },
        },
      ],
      workspace: {
        files: [
          {
            path: 'big.ts',
            content: 'x'.repeat(200_000),
            redacted: true,
          },
        ],
        problemDescription: 'test',
      },
    };

    const result = enforceContextSize(context, {
      maxTotalBytes: 50_000,
      maxWorkspaceBytes: 30_000,
      maxArtifactBytes: 80_000,
    });

    // Workspace should be truncated
    const wsBytes = result.workspace.files.reduce(
      (s, f) => s + Buffer.byteLength(f.content, 'utf-8'),
      0,
    );
    expect(wsBytes).toBeLessThanOrEqual(30_000);

    // Artifact should be preserved (small enough)
    expect(result.artifacts).toHaveLength(1);
    expect(result.artifacts[0].content).toHaveProperty('title');
  });

  test('SIZE-5: total context never exceeds maximum', () => {
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [
        {
          artifactId: 'art-1' as UuidType,
          artifactType: 'plan',
          version: 1,
          content: { data: 'y'.repeat(50_000) },
        },
      ],
      workspace: {
        files: [
          {
            path: 'big.ts',
            content: 'x'.repeat(200_000),
            redacted: true,
          },
        ],
        problemDescription: 'test',
      },
    };

    const result = enforceContextSize(context, {
      maxTotalBytes: 100_000,
      maxWorkspaceBytes: 80_000,
      maxArtifactBytes: 60_000,
    });

    // Verify the result is bounded
    const totalBytes = Buffer.byteLength(JSON.stringify(result), 'utf-8');
    expect(totalBytes).toBeLessThanOrEqual(100_000 + 2000); // Margin for JSON overhead
  });
});

// ============================================================================
// enforceContextSize() — edge cases
// ============================================================================

describe('enforceContextSize() edge cases', () => {
  test('SIZE-6: handles empty workspace files', () => {
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: { files: [], problemDescription: 'test' },
    };

    const result = enforceContextSize(context, { maxTotalBytes: 1000 });

    expect(result.workspace.files).toEqual([]);
    expect(result.session.sessionId).toBe('s1');
  });

  test('SIZE-7: handles empty artifacts', () => {
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: {
        files: [{ path: 'a.ts', content: 'code', redacted: true }],
        problemDescription: 'test',
      },
    };

    const result = enforceContextSize(context);

    expect(result.artifacts).toEqual([]);
    expect(result.workspace.files).toHaveLength(1);
  });

  test('SIZE-8: uses default options when none provided', () => {
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: {
        files: [{ path: 'a.ts', content: 'small', redacted: true }],
        problemDescription: 'test',
      },
    };

    const result = enforceContextSize(context);

    // Small content should pass through unchanged with defaults
    expect(result.workspace.files[0].content).toBe('small');
  });
});

// ============================================================================
// enforceContextSize() — immutability
// ============================================================================

describe('enforceContextSize() immutability', () => {
  test('SIZE-IMMUT-1: does not mutate input context', () => {
    const originalContent = 'x'.repeat(200_000);
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: {
        files: [{ path: 'big.ts', content: originalContent, redacted: true }],
        problemDescription: 'test',
      },
    };

    enforceContextSize(context, { maxWorkspaceBytes: 1000 });

    // Original should be unchanged
    expect(context.workspace.files[0].content).toBe(originalContent);
    expect(context.workspace.files[0].content.length).toBe(200_000);
  });
});
