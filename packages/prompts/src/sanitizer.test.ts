import { describe, test, expect } from 'vitest';
import { sanitizeContext } from './sanitizer.js';
import type { PromptContext } from './types.js';

// ============================================================================
// Test fixtures
// ============================================================================

function mockContext(files?: Array<{ path: string; content: string; redacted?: boolean }>): PromptContext {
  return {
    session: { sessionId: 'session-001', state: 'open' },
    artifacts: [],
    workspace: {
      files: (files ?? [{ path: 'src/main.ts', content: 'console.log("hello")', redacted: false }]).map(
        (f) => ({ ...f, redacted: f.redacted ?? false })
      ),
      problemDescription: 'Test problem',
    },
  };
}

// ============================================================================
// Normal content preservation
// ============================================================================

describe('sanitizeContext() preserves normal content', () => {
  test('returns context with empty files array without error', () => {
    const context = mockContext([]);
    const result = sanitizeContext(context);

    expect(result.workspace.files).toEqual([]);
    expect(result.session).toEqual(context.session);
    expect(result.workspace.problemDescription).toBe('Test problem');
  });

  test('returns unchanged context when within limits', () => {
    const context = mockContext([
      { path: 'a.ts', content: 'const x = 1;' },
    ]);
    const result = sanitizeContext(context);

    expect(result.workspace.files.length).toBe(1);
    expect(result.workspace.files[0].content).toBe('const x = 1;');
  });

  test('preserves session and artifacts unchanged', () => {
    const context = mockContext();
    const result = sanitizeContext(context);

    expect(result.session).toEqual(context.session);
    expect(result.artifacts).toEqual(context.artifacts);
  });

  test('preserves file metadata (path, redacted, language)', () => {
    const context: PromptContext = {
      session: { sessionId: 's1', state: 'open' },
      artifacts: [],
      workspace: {
        files: [{ path: 'src/app.ts', content: 'code', redacted: true, language: 'typescript' }],
        problemDescription: 'test',
      },
    };
    const result = sanitizeContext(context);

    expect(result.workspace.files[0].path).toBe('src/app.ts');
    expect(result.workspace.files[0].redacted).toBe(true);
    expect(result.workspace.files[0].language).toBe('typescript');
  });
});

// ============================================================================
// Per-file truncation
// ============================================================================

describe('sanitizeContext() per-file truncation', () => {
  test('truncates file exceeding per-file limit', () => {
    const longContent = 'a'.repeat(100_000); // 100KB
    const context = mockContext([
      { path: 'big.ts', content: longContent },
    ]);

    const result = sanitizeContext(context, { maxFileBytes: 50_000 });

    expect(result.workspace.files[0].content.length).toBeLessThan(longContent.length);
    expect(result.workspace.files[0].content).toContain('[TRUNCATED]');
  });

  test('does not truncate file within per-file limit', () => {
    const content = 'a'.repeat(1000);
    const context = mockContext([
      { path: 'small.ts', content },
    ]);

    const result = sanitizeContext(context, { maxFileBytes: 50_000 });

    expect(result.workspace.files[0].content).toBe(content);
  });
});

// ============================================================================
// Total context enforcement
// ============================================================================

describe('sanitizeContext() total context enforcement', () => {
  test('enforces total context limit across files', () => {
    const files = Array.from({ length: 20 }, (_, i) => ({
      path: `file${i}.ts`,
      content: 'x'.repeat(50_000), // 50KB each = 1MB total
    }));
    const context = mockContext(files);

    const result = sanitizeContext(context, {
      maxFileBytes: 100_000,
      maxTotalBytes: 200_000,
    });

    // Should have fewer files than original
    expect(result.workspace.files.length).toBeLessThan(20);

    // Total content should be bounded
    const totalBytes = result.workspace.files.reduce(
      (sum, f) => sum + new TextEncoder().encode(f.content).length,
      0
    );
    expect(totalBytes).toBeLessThanOrEqual(200_000);
  });
});

// ============================================================================
// Binary content stripping
// ============================================================================

describe('sanitizeContext() binary content stripping', () => {
  test('strips content with null bytes', () => {
    const context = mockContext([
      { path: 'data.bin', content: 'hello\0world' },
    ]);

    const result = sanitizeContext(context);

    expect(result.workspace.files[0].content).toBe('[BINARY CONTENT REMOVED]');
  });

  test('strips content with PNG signature', () => {
    const context = mockContext([
      { path: 'image.png', content: '\x89PNGrest of file' },
    ]);

    const result = sanitizeContext(context);

    expect(result.workspace.files[0].content).toBe('[BINARY CONTENT REMOVED]');
  });

  test('strips content with PDF signature', () => {
    const context = mockContext([
      { path: 'doc.pdf', content: '%PDF-1.4 rest of file' },
    ]);

    const result = sanitizeContext(context);

    expect(result.workspace.files[0].content).toBe('[BINARY CONTENT REMOVED]');
  });

  test('preserves non-binary content', () => {
    const context = mockContext([
      { path: 'code.ts', content: 'export function hello() { return "world"; }' },
    ]);

    const result = sanitizeContext(context);

    expect(result.workspace.files[0].content).toBe(
      'export function hello() { return "world"; }'
    );
  });
});

// ============================================================================
// Immutability
// ============================================================================

describe('sanitizeContext() immutability', () => {
  test('does not mutate input context', () => {
    const originalContent = 'a'.repeat(100_000);
    const context = mockContext([
      { path: 'big.ts', content: originalContent },
    ]);

    const originalFilesRef = context.workspace.files;
    sanitizeContext(context, { maxFileBytes: 50_000 });

    // Original context should be unchanged
    expect(context.workspace.files).toBe(originalFilesRef);
    expect(context.workspace.files[0].content).toBe(originalContent);
  });
});

// ============================================================================
// Default options
// ============================================================================

describe('sanitizeContext() default options', () => {
  test('uses default limits when no options provided', () => {
    // File under default 50KB limit should pass through unchanged
    const smallContent = 'x'.repeat(1000);
    const context = mockContext([
      { path: 'small.ts', content: smallContent },
    ]);

    const result = sanitizeContext(context);
    expect(result.workspace.files[0].content).toBe(smallContent);
  });
});
