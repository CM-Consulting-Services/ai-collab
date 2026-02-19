import * as vscode from 'vscode';
import * as path from 'path';
import type { Patch } from '@ai-collab/protocol';

export type ConflictSeverity = 'warning' | 'error';

export interface ConflictInfo {
  filePath: string;
  reason: string;
  severity: ConflictSeverity;
}

/**
 * Detects potential conflicts before applying a patch.
 * PATCH-CONFLICT-DETECT-1: Checks file modification times against patch creation time.
 */
export class ConflictDetector {
  constructor(
    private readonly workspaceRoot: string,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Detect conflicts for all target files in the patch.
   *
   * @param patch - The patch artifact to check
   * @returns Array of detected conflicts (empty = no conflicts)
   */
  async detectConflicts(patch: Patch): Promise<ConflictInfo[]> {
    const conflicts: ConflictInfo[] = [];
    const patchCreatedAt = new Date(patch.createdAt).getTime();

    for (const file of patch.targetFiles) {
      const filePath = path.join(this.workspaceRoot, file.path);
      const uri = vscode.Uri.file(filePath);

      try {
        const stat = await vscode.workspace.fs.stat(uri);
        // stat.mtime is in milliseconds
        if (stat.mtime > patchCreatedAt) {
          conflicts.push({
            filePath: file.path,
            reason: `File was modified after patch was created (file: ${new Date(stat.mtime).toISOString()}, patch: ${patch.createdAt})`,
            severity: 'warning'
          });
          this.outputChannel.appendLine(
            `[ConflictDetector] Warning: ${file.path} modified after patch creation`
          );
        }
      } catch (e) {
        // File not found or permission error — treat as error-severity conflict
        const message = e instanceof Error ? e.message : String(e);
        const isNotFound =
          message.includes('ENOENT') ||
          message.includes('FileNotFound') ||
          message.includes('not found') ||
          message.includes('EntryNotFound') ||
          (e as { code?: string }).code === 'FileNotFound';

        conflicts.push({
          filePath: file.path,
          reason: isNotFound
            ? `File not found: ${file.path}`
            : `Cannot stat file: ${message}`,
          severity: 'error'
        });
        this.outputChannel.appendLine(
          `[ConflictDetector] Error: ${file.path} - ${message}`
        );
      }
    }

    return conflicts;
  }

  /**
   * Format conflict list into a human-readable message.
   *
   * @param conflicts - Array of conflicts to format
   * @returns Multi-line string describing all conflicts
   */
  static formatConflictMessage(conflicts: ConflictInfo[]): string {
    return conflicts
      .map(c => `[${c.severity.toUpperCase()}] ${c.filePath}: ${c.reason}`)
      .join('\n');
  }
}
