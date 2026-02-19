import type { PatchArtifactType } from '@ai-collab/protocol';

/**
 * Create a mock Patch artifact for testing.
 * Contains 1 file with 2 hunks with valid oldRange/newRange/oldContent/newContent.
 *
 * @returns A valid PatchArtifactType object
 */
export function createMockPatch(): PatchArtifactType {
  return {
    artifactId: 'patch-artifact-001',
    artifactType: 'patch',
    sessionId: 'session-test-001',
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    tags: [],
    appliesTo: { artifactId: 'decision-artifact-001', version: 1 },
    summary: 'Test patch for unit tests',
    targetFiles: [
      {
        path: 'src/test-file.ts',
        language: 'typescript',
        hunks: [
          {
            oldRange: { start: 0, count: 2 },
            newRange: { start: 0, count: 3 },
            oldContent: 'line1\nline2',
            newContent: 'line1\nline2-modified\nline2b'
          },
          {
            oldRange: { start: 5, count: 1 },
            newRange: { start: 6, count: 2 },
            oldContent: 'line6',
            newContent: 'line6-modified\nline6b'
          }
        ]
      }
    ]
  };
}

/**
 * Create a mock Patch artifact with multiple files.
 *
 * @returns A valid PatchArtifactType object with 2 files
 */
export function createMockPatchMultiFile(): PatchArtifactType {
  return {
    artifactId: 'patch-artifact-002',
    artifactType: 'patch',
    sessionId: 'session-test-001',
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    model: { vendor: 'anthropic', name: 'claude-3-opus' },
    tags: [],
    appliesTo: { artifactId: 'decision-artifact-001', version: 1 },
    summary: 'Multi-file test patch',
    targetFiles: [
      {
        path: 'src/file-a.ts',
        language: 'typescript',
        hunks: [
          {
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: 'const a = 1;',
            newContent: 'const a = 2;'
          }
        ]
      },
      {
        path: 'src/file-b.ts',
        language: 'typescript',
        hunks: [
          {
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 2 },
            oldContent: 'const b = 1;',
            newContent: 'const b = 2;\nconst b2 = 3;'
          }
        ]
      }
    ]
  };
}
