import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { PatchApplicator, validateWorkspacePath } from '../../utils/patch-applicator.js';
import { createMockPatch } from '../fixtures/artifacts.js';
import type { PatchArtifactType } from '@ai-collab/protocol';

describe('validateWorkspacePath', () => {
  it('returns true for a simple relative path', () => {
    expect(validateWorkspacePath('/workspace', 'src/file.ts')).toBe(true);
  });

  it('returns false for an absolute path', () => {
    expect(validateWorkspacePath('/workspace', '/etc/passwd')).toBe(false);
  });

  it('returns false for a path traversal attempt', () => {
    expect(validateWorkspacePath('/workspace', '../../etc/passwd')).toBe(false);
  });

  it('returns false for a path that starts inside workspace but escapes', () => {
    expect(validateWorkspacePath('/workspace', 'src/../../../etc/passwd')).toBe(false);
  });

  it('returns true for a nested relative path', () => {
    expect(validateWorkspacePath('/workspace', 'src/utils/helper.ts')).toBe(true);
  });
});

describe('PatchApplicator', () => {
  let outputChannel: vscode.OutputChannel;

  beforeEach(() => {
    vi.clearAllMocks();
    outputChannel = {
      appendLine: vi.fn(),
      show: vi.fn(),
      hide: vi.fn(),
      dispose: vi.fn(),
      name: 'Test',
      append: vi.fn(),
      clear: vi.fn(),
      replace: vi.fn()
    } as unknown as vscode.OutputChannel;
  });

  function getMockFs() {
    return vscode.workspace.fs as unknown as {
      readFile: ReturnType<typeof vi.fn>;
      writeFile: ReturnType<typeof vi.fn>;
      stat: ReturnType<typeof vi.fn>;
      createDirectory: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  }

  describe('applyPatch', () => {
    it('PATCH-APPLY-ATOMIC-1: writes all files on success', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      // File has: line1\nline2\nline3\nline4\nline5\nline6\nline7
      const fileContent = 'line1\nline2\nline3\nline4\nline5\nline6\nline7';
      mockFs.readFile = vi.fn().mockResolvedValue(Buffer.from(fileContent, 'utf-8'));
      mockFs.writeFile = vi.fn().mockResolvedValue(undefined);

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0, 1]));

      const applicator = new PatchApplicator('/workspace', outputChannel);
      const result = await applicator.applyPatch(patch, selection);

      expect(result.ok).toBe(true);
      expect(mockFs.writeFile).toHaveBeenCalledTimes(1);
    });

    it('PATCH-APPLY-ATOMIC-1: rolls back written files on write failure', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      const fileContent = 'line1\nline2\nline3\nline4\nline5\nline6\nline7';
      const originalBytes = Buffer.from(fileContent, 'utf-8');
      // Phase 1 read + Phase 2 snapshot both succeed; write fails
      mockFs.readFile = vi.fn().mockResolvedValue(originalBytes);
      mockFs.writeFile = vi.fn().mockRejectedValue(new Error('Disk full'));

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0]));

      const applicator = new PatchApplicator('/workspace', outputChannel);
      const result = await applicator.applyPatch(patch, selection);

      expect(result.ok).toBe(false);
      // No files were written successfully before the failure, so no rollback writes needed
      // writeFile was called once (the failing write)
      expect(mockFs.writeFile).toHaveBeenCalledTimes(1);
    });

    it('PATCH-APPLY-ERROR-NOT-FOUND-1: returns error when file not found', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      const notFoundError = new Error('FileNotFound: no such file');
      (notFoundError as NodeJS.ErrnoException).code = 'FileNotFound';
      mockFs.readFile = vi.fn().mockRejectedValue(notFoundError);
      mockFs.writeFile = vi.fn();

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0]));

      const applicator = new PatchApplicator('/workspace', outputChannel);
      const result = await applicator.applyPatch(patch, selection);

      expect(result.ok).toBe(false);
      expect(result.error?.message).toContain('File not found');
      expect(result.error?.code).toBe('PATCH_FILE_NOT_FOUND');
      // writeFile should NOT be called (fail before write phase)
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });

    it('PATCH-APPLY-ERROR-PERMISSION-1: returns error on permission denied', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      const permError = new Error('EACCES: permission denied');
      mockFs.readFile = vi.fn().mockRejectedValue(permError);
      mockFs.writeFile = vi.fn();

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0]));

      const applicator = new PatchApplicator('/workspace', outputChannel);
      const result = await applicator.applyPatch(patch, selection);

      expect(result.ok).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
      expect(result.error?.code).toBe('PATCH_PERMISSION_DENIED');
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });

    it('PATCH-APPLY-ERROR-INVALID-HUNK-1: returns error for out-of-bounds hunk', async () => {
      const patch: PatchArtifactType = {
        ...createMockPatch(),
        targetFiles: [
          {
            path: 'src/test-file.ts',
            language: 'typescript',
            hunks: [
              {
                // Hunk that references lines beyond file length
                oldRange: { start: 100, count: 5 },
                newRange: { start: 100, count: 3 },
                oldContent: 'line100\nline101\nline102\nline103\nline104',
                newContent: 'new100\nnew101\nnew102'
              }
            ]
          }
        ]
      };

      const mockFs = getMockFs();
      // File has only 3 lines
      mockFs.readFile = vi.fn().mockResolvedValue(Buffer.from('line1\nline2\nline3', 'utf-8'));
      mockFs.writeFile = vi.fn();

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0]));

      const applicator = new PatchApplicator('/workspace', outputChannel);
      const result = await applicator.applyPatch(patch, selection);

      expect(result.ok).toBe(false);
      expect(result.error?.message).toContain('Invalid hunk in');
      expect(result.error?.code).toBe('PATCH_INVALID_HUNK');
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });

    it('PATCH-APPLY-TRAVERSAL-1: returns error for path traversal attempt', async () => {
      const patch: PatchArtifactType = {
        ...createMockPatch(),
        targetFiles: [
          {
            path: '../../etc/passwd',
            language: 'text',
            hunks: [
              {
                oldRange: { start: 0, count: 1 },
                newRange: { start: 0, count: 1 },
                oldContent: 'root:x:0:0',
                newContent: 'evil'
              }
            ]
          }
        ]
      };

      const mockFs = getMockFs();
      mockFs.readFile = vi.fn();
      mockFs.writeFile = vi.fn();

      const selection = new Map<string, Set<number>>();
      selection.set('../../etc/passwd', new Set([0]));

      const applicator = new PatchApplicator('/workspace', outputChannel);
      const result = await applicator.applyPatch(patch, selection);

      expect(result.ok).toBe(false);
      expect(result.error?.code).toBe('PATCH_PATH_TRAVERSAL');
      expect(result.error?.message).toContain('path escapes workspace root');
      // readFile and writeFile must NOT be called
      expect(mockFs.readFile).not.toHaveBeenCalled();
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });

    it('PATCH-OFFSET-CALC-1: correctly applies offset when multiple hunks applied', async () => {
      // A patch with 2 hunks where first hunk adds lines, second hunk must account for offset
      const patch: PatchArtifactType = {
        ...createMockPatch(),
        targetFiles: [
          {
            path: 'src/test-file.ts',
            language: 'typescript',
            hunks: [
              {
                // At line 0, replace 1 line with 3 lines (+2 offset)
                oldRange: { start: 0, count: 1 },
                newRange: { start: 0, count: 3 },
                oldContent: 'line1',
                newContent: 'lineA\nlineB\nlineC'
              },
              {
                // At line 2 (in original), should now be at line 4 (2+2 offset) in modified file
                oldRange: { start: 2, count: 1 },
                newRange: { start: 4, count: 1 },
                oldContent: 'line3',
                newContent: 'line3-modified'
              }
            ]
          }
        ]
      };

      const mockFs = getMockFs();
      const fileContent = 'line1\nline2\nline3\nline4\nline5';
      mockFs.readFile = vi.fn().mockResolvedValue(Buffer.from(fileContent, 'utf-8'));

      let writtenContent = '';
      mockFs.writeFile = vi.fn().mockImplementation((_uri: vscode.Uri, data: Uint8Array) => {
        writtenContent = Buffer.from(data).toString('utf-8');
        return Promise.resolve();
      });

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0, 1]));

      const applicator = new PatchApplicator('/workspace', outputChannel);
      const result = await applicator.applyPatch(patch, selection);

      expect(result.ok).toBe(true);
      expect(writtenContent).toContain('lineA');
      expect(writtenContent).toContain('lineB');
      expect(writtenContent).toContain('lineC');
      expect(writtenContent).toContain('line3-modified');
    });

    it('skips files not in selection', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();
      mockFs.readFile = vi.fn().mockResolvedValue(Buffer.from('content', 'utf-8'));
      mockFs.writeFile = vi.fn().mockResolvedValue(undefined);

      // Empty selection - no hunks selected
      const selection = new Map<string, Set<number>>();

      const applicator = new PatchApplicator('/workspace', outputChannel);
      const result = await applicator.applyPatch(patch, selection);

      expect(result.ok).toBe(true);
      expect(mockFs.readFile).not.toHaveBeenCalled();
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });
  });
});
