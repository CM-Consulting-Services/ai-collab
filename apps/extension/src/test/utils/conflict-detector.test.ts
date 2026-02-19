import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { ConflictDetector } from '../../utils/conflict-detector.js';
import { createMockPatch } from '../fixtures/artifacts.js';

describe('ConflictDetector', () => {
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

  describe('detectConflicts', () => {
    it('PATCH-CONFLICT-DETECT-1: returns conflict when file is newer than patch', async () => {
      const patch = createMockPatch();
      // patch.createdAt = '2026-01-01T00:00:00.000Z'
      const patchTime = new Date('2026-01-01T00:00:00.000Z').getTime();
      // File mtime is after patch creation
      const fileMtime = patchTime + 1000;

      vi.mocked(vscode.workspace.fs.stat as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
        mtime: fileMtime,
        ctime: fileMtime,
        size: 100,
        type: 1
      });

      const detector = new ConflictDetector('/workspace', outputChannel);
      const conflicts = await detector.detectConflicts(patch);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].filePath).toBe('src/test-file.ts');
      expect(conflicts[0].severity).toBe('warning');
    });

    it('returns no conflicts when file is older than patch', async () => {
      const patch = createMockPatch();
      const patchTime = new Date('2026-01-01T00:00:00.000Z').getTime();
      // File mtime is before patch creation
      const fileMtime = patchTime - 5000;

      vi.mocked(vscode.workspace.fs.stat as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
        mtime: fileMtime,
        ctime: fileMtime,
        size: 100,
        type: 1
      });

      const detector = new ConflictDetector('/workspace', outputChannel);
      const conflicts = await detector.detectConflicts(patch);

      expect(conflicts).toHaveLength(0);
    });

    it('PATCH-APPLY-ERROR-NOT-FOUND-1: FileNotFound error produces error-severity conflict', async () => {
      const patch = createMockPatch();

      const notFoundError = new Error('FileNotFound: No such file');
      (notFoundError as NodeJS.ErrnoException).code = 'FileNotFound';

      vi.mocked(vscode.workspace.fs.stat as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(notFoundError);

      const detector = new ConflictDetector('/workspace', outputChannel);
      const conflicts = await detector.detectConflicts(patch);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].severity).toBe('error');
      expect(conflicts[0].filePath).toBe('src/test-file.ts');
    });

    it('stat error → error severity (fail closed)', async () => {
      const patch = createMockPatch();

      const statError = new Error('EACCES: permission denied');

      vi.mocked(vscode.workspace.fs.stat as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(statError);

      const detector = new ConflictDetector('/workspace', outputChannel);
      const conflicts = await detector.detectConflicts(patch);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].severity).toBe('error');
    });
  });

  describe('formatConflictMessage', () => {
    it('formats single conflict correctly', () => {
      const conflicts = [
        { filePath: 'src/foo.ts', reason: 'File modified after patch', severity: 'warning' as const }
      ];
      const msg = ConflictDetector.formatConflictMessage(conflicts);
      expect(msg).toContain('[WARNING]');
      expect(msg).toContain('src/foo.ts');
      expect(msg).toContain('File modified after patch');
    });

    it('formats multiple conflicts with newlines', () => {
      const conflicts = [
        { filePath: 'src/a.ts', reason: 'reason A', severity: 'warning' as const },
        { filePath: 'src/b.ts', reason: 'reason B', severity: 'error' as const }
      ];
      const msg = ConflictDetector.formatConflictMessage(conflicts);
      expect(msg).toContain('[WARNING]');
      expect(msg).toContain('[ERROR]');
      expect(msg.split('\n')).toHaveLength(2);
    });
  });
});
