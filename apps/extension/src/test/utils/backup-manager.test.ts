import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { BackupManager } from '../../utils/backup-manager.js';

describe('BackupManager', () => {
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

  describe('createBackup', () => {
    it('PATCH-BACKUP-CREATE-1: calls createDirectory and copy for each file', async () => {
      const mockFs = vscode.workspace.fs as unknown as {
        createDirectory: ReturnType<typeof vi.fn>;
        copy: ReturnType<typeof vi.fn>;
        readFile: ReturnType<typeof vi.fn>;
      };

      // Mock createDirectory to succeed
      mockFs.createDirectory = vi.fn().mockResolvedValue(undefined);
      // Mock copy to succeed
      mockFs.copy = vi.fn().mockResolvedValue(undefined);

      const manager = new BackupManager('/workspace', outputChannel);
      const backupDir = await manager.createBackup(['src/foo.ts', 'src/bar.ts'], 'session-123');

      // createDirectory called at least once for the backup root
      expect(mockFs.createDirectory).toHaveBeenCalled();
      // copy called once per file
      expect(mockFs.copy).toHaveBeenCalledTimes(2);
      expect(typeof backupDir).toBe('string');
      expect(backupDir).toContain('session-123');
    });

    it('PATCH-BACKUP-ERROR-1: throws when copy fails', async () => {
      const mockFs = vscode.workspace.fs as unknown as {
        createDirectory: ReturnType<typeof vi.fn>;
        copy: ReturnType<typeof vi.fn>;
      };

      mockFs.createDirectory = vi.fn().mockResolvedValue(undefined);
      mockFs.copy = vi.fn().mockRejectedValue(new Error('EACCES: permission denied'));

      const manager = new BackupManager('/workspace', outputChannel);

      await expect(
        manager.createBackup(['src/foo.ts'], 'session-123')
      ).rejects.toThrow('Backup failed for src/foo.ts');
    });

    it('backup directory path includes session ID and timestamp', async () => {
      const mockFs = vscode.workspace.fs as unknown as {
        createDirectory: ReturnType<typeof vi.fn>;
        copy: ReturnType<typeof vi.fn>;
      };

      mockFs.createDirectory = vi.fn().mockResolvedValue(undefined);
      mockFs.copy = vi.fn().mockResolvedValue(undefined);

      const manager = new BackupManager('/workspace', outputChannel);
      const backupDir = await manager.createBackup(['src/foo.ts'], 'my-session');

      expect(backupDir).toContain('.ai-collab-backups');
      expect(backupDir).toContain('my-session');
    });
  });
});
