import * as vscode from 'vscode';
import * as path from 'path';

/**
 * Creates backups of files before applying patches.
 * PATCH-BACKUP-CREATE-1: Copies files to a timestamped backup directory.
 */
export class BackupManager {
  constructor(
    private readonly workspaceRoot: string,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Create a backup of the specified files.
   *
   * @param filePaths - Relative file paths (relative to workspaceRoot) to back up
   * @param sessionId - Session ID used as part of the backup directory name
   * @returns The path of the created backup directory
   * @throws If any file cannot be copied to the backup location
   */
  async createBackup(filePaths: string[], sessionId: string): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(
      this.workspaceRoot,
      '.ai-collab-backups',
      `${sessionId}-${timestamp}`
    );

    const backupDirUri = vscode.Uri.file(backupDir);
    await vscode.workspace.fs.createDirectory(backupDirUri);

    for (const filePath of filePaths) {
      const sourceUri = vscode.Uri.file(path.join(this.workspaceRoot, filePath));
      const destUri = vscode.Uri.file(path.join(backupDir, filePath));

      // Ensure the parent directory for this file exists in the backup
      const destDir = path.dirname(dest(filePath, backupDir));
      const destDirUri = vscode.Uri.file(destDir);
      await vscode.workspace.fs.createDirectory(destDirUri);

      try {
        await vscode.workspace.fs.copy(sourceUri, destUri, { overwrite: true });
        this.outputChannel.appendLine(`[BackupManager] Backed up: ${filePath}`);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        this.outputChannel.appendLine(`[BackupManager] Failed to back up ${filePath}: ${message}`);
        throw new Error(`Backup failed for ${filePath}: ${message}`);
      }
    }

    this.outputChannel.appendLine(`[BackupManager] Backup created at: ${backupDir}`);
    return backupDir;
  }
}

function dest(filePath: string, backupDir: string): string {
  return path.join(backupDir, filePath);
}
