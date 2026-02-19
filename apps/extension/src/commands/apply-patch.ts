import * as vscode from 'vscode';
import type { Patch } from '@ai-collab/protocol';
import { PatchApplicator } from '../utils/patch-applicator.js';
import { ConflictDetector } from '../utils/conflict-detector.js';
import { BackupManager } from '../utils/backup-manager.js';

/**
 * Command handler for applying a patch to workspace files.
 * Performs conflict detection, optional backup, and atomic patch application.
 *
 * @param patch - The patch artifact to apply
 * @param selection - Map of filePath → Set<hunkIndex> for which hunks to apply
 * @param workspaceRoot - Absolute path to the workspace root
 * @param outputChannel - Output channel for logging
 */
export async function applyPatchCommand(
  patch: Patch,
  selection: Map<string, Set<number>>,
  workspaceRoot: string,
  outputChannel: vscode.OutputChannel
): Promise<void> {
  const conflictDetector = new ConflictDetector(workspaceRoot, outputChannel);
  const conflicts = await conflictDetector.detectConflicts(patch);

  if (conflicts.length > 0) {
    const message = ConflictDetector.formatConflictMessage(conflicts);
    const choice = await vscode.window.showWarningMessage(
      `Conflicts detected in ${conflicts.length} file(s).`,
      { modal: true, detail: message },
      'Abort',
      'Force Apply'
    );
    if (choice !== 'Force Apply') {
      outputChannel.appendLine('[applyPatch] User aborted due to conflicts.');
      return;
    }
  }

  // Create backup if setting enabled (default: true)
  const config = vscode.workspace.getConfiguration('aiCollab');
  const backupEnabled: boolean = config.get('patch.backupBeforeApply', true);

  if (backupEnabled) {
    const backupManager = new BackupManager(workspaceRoot, outputChannel);
    const filePaths = patch.targetFiles.map(f => f.path);
    try {
      const backupDir = await backupManager.createBackup(filePaths, patch.sessionId);
      outputChannel.appendLine(`[applyPatch] Backup created: ${backupDir}`);
    } catch (e) {
      await vscode.window.showErrorMessage(
        `Backup failed: ${e instanceof Error ? e.message : String(e)}. Patch application aborted.`,
        'OK'
      );
      return;
    }
  }

  const applicator = new PatchApplicator(workspaceRoot, outputChannel);
  const result = await applicator.applyPatch(patch, selection);

  if (result.ok) {
    await vscode.window.showInformationMessage(
      `Patch applied successfully to ${result.appliedFiles?.length ?? 0} file(s).`
    );
  } else {
    await vscode.window.showErrorMessage(
      `Patch application failed: ${result.error?.message ?? 'Unknown error'}`
    );
  }
}
