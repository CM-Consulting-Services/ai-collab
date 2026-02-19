import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { createMockPatch } from '../fixtures/artifacts.js';

// Mock modules — must be at top level for vitest hoisting
vi.mock('../../utils/conflict-detector.js', () => ({
  ConflictDetector: vi.fn()
}));

vi.mock('../../utils/backup-manager.js', () => ({
  BackupManager: vi.fn()
}));

vi.mock('../../utils/patch-applicator.js', () => ({
  PatchApplicator: vi.fn()
}));

describe('applyPatchCommand', () => {
  let outputChannel: vscode.OutputChannel;

  // Default mock instances
  let mockDetectConflicts: ReturnType<typeof vi.fn>;
  let mockCreateBackup: ReturnType<typeof vi.fn>;
  let mockApplyPatch: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();

    // Set up default behavior
    mockDetectConflicts = vi.fn().mockResolvedValue([]);
    mockCreateBackup = vi.fn().mockResolvedValue('/workspace/.ai-collab-backups/session-ts');
    mockApplyPatch = vi.fn().mockResolvedValue({ ok: true, appliedFiles: ['src/test-file.ts'] });

    const { ConflictDetector } = await import('../../utils/conflict-detector.js');
    const { BackupManager } = await import('../../utils/backup-manager.js');
    const { PatchApplicator } = await import('../../utils/patch-applicator.js');

    vi.mocked(ConflictDetector).mockImplementation(() => ({
      detectConflicts: mockDetectConflicts
    }));
    // Mock static method on the constructor
    Object.assign(vi.mocked(ConflictDetector), {
      formatConflictMessage: vi.fn().mockReturnValue('conflict details')
    });

    vi.mocked(BackupManager).mockImplementation(() => ({
      createBackup: mockCreateBackup
    }));

    vi.mocked(PatchApplicator).mockImplementation(() => ({
      applyPatch: mockApplyPatch
    }));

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

    vi.mocked(vscode.window.showInformationMessage).mockResolvedValue(undefined);
    vi.mocked(vscode.window.showErrorMessage).mockResolvedValue(undefined);
    vi.mocked(vscode.window.showWarningMessage).mockResolvedValue(undefined);

    // Mock configuration — backup enabled by default
    vi.mocked(vscode.workspace.getConfiguration).mockReturnValue({
      get: vi.fn().mockReturnValue(true)
    } as unknown as vscode.WorkspaceConfiguration);
  });

  it('PATCH-BACKUP-CREATE-1: creates backup before applying when setting enabled', async () => {
    const { applyPatchCommand } = await import('../../commands/apply-patch.js');
    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();
    selection.set('src/test-file.ts', new Set([0]));

    await applyPatchCommand(patch, selection, '/workspace', outputChannel);

    expect(mockCreateBackup).toHaveBeenCalled();
    expect(mockApplyPatch).toHaveBeenCalled();

    // Backup should happen before apply
    const backupCallOrder = mockCreateBackup.mock.invocationCallOrder[0];
    const applyCallOrder = mockApplyPatch.mock.invocationCallOrder[0];
    expect(backupCallOrder).toBeLessThan(applyCallOrder);
  });

  it('PATCH-CONFLICT-DIALOG-1: shows conflict dialog when conflicts detected', async () => {
    // Override conflict detection to return a conflict
    mockDetectConflicts.mockResolvedValue([
      { filePath: 'src/test-file.ts', reason: 'File modified', severity: 'warning' }
    ]);

    vi.mocked(vscode.window.showWarningMessage).mockResolvedValue('Abort' as unknown as vscode.MessageItem);

    const { applyPatchCommand } = await import('../../commands/apply-patch.js');
    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();
    selection.set('src/test-file.ts', new Set([0]));

    await applyPatchCommand(patch, selection, '/workspace', outputChannel);

    expect(vscode.window.showWarningMessage).toHaveBeenCalled();
  });

  it('user abort stops application', async () => {
    // Override conflict detection
    mockDetectConflicts.mockResolvedValue([
      { filePath: 'src/test-file.ts', reason: 'File modified', severity: 'warning' }
    ]);

    // User clicks Abort (not 'Force Apply')
    vi.mocked(vscode.window.showWarningMessage).mockResolvedValue('Abort' as unknown as vscode.MessageItem);

    const { applyPatchCommand } = await import('../../commands/apply-patch.js');
    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();
    selection.set('src/test-file.ts', new Set([0]));

    await applyPatchCommand(patch, selection, '/workspace', outputChannel);

    // applyPatch should NOT have been called
    expect(mockApplyPatch).not.toHaveBeenCalled();
    expect(outputChannel.appendLine).toHaveBeenCalledWith(
      expect.stringContaining('aborted')
    );
  });

  it('PATCH-APPLY-ERROR-NOT-FOUND-1: shows error notification on apply failure', async () => {
    // Override apply to return failure
    mockApplyPatch.mockResolvedValue({
      ok: false,
      error: { message: 'PATCH-APPLY-ERROR-NOT-FOUND-1: File not found' }
    });

    const { applyPatchCommand } = await import('../../commands/apply-patch.js');
    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();

    await applyPatchCommand(patch, selection, '/workspace', outputChannel);

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('Patch application failed')
    );
  });

  it('aborts if backup creation fails', async () => {
    // Override backup to fail
    mockCreateBackup.mockRejectedValue(new Error('Disk full'));

    vi.mocked(vscode.window.showErrorMessage).mockResolvedValue('OK' as unknown as vscode.MessageItem);

    const { applyPatchCommand } = await import('../../commands/apply-patch.js');
    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();
    selection.set('src/test-file.ts', new Set([0]));

    await applyPatchCommand(patch, selection, '/workspace', outputChannel);

    // Apply should NOT be called since backup failed
    expect(mockApplyPatch).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('Backup failed'),
      'OK'
    );
  });

  it('shows success notification on successful apply', async () => {
    const { applyPatchCommand } = await import('../../commands/apply-patch.js');
    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();
    selection.set('src/test-file.ts', new Set([0]));

    await applyPatchCommand(patch, selection, '/workspace', outputChannel);

    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('Patch applied successfully')
    );
  });
});
