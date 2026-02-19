import * as vscode from 'vscode';
import * as path from 'path';
import type { Patch, PatchFile, PatchHunk } from '@ai-collab/protocol';
import { calculateLineOffset, validateHunkRange } from './hunk-calculator.js';

export interface ApplyResult {
  ok: boolean;
  appliedFiles?: string[];
  error?: {
    code: PatchApplyErrorCode;
    message: string;
    details?: unknown;
  };
}

export type PatchApplyErrorCode =
  | 'PATCH_FILE_NOT_FOUND'
  | 'PATCH_CONFLICT_DETECTED'
  | 'PATCH_PERMISSION_DENIED'
  | 'PATCH_INVALID_HUNK'
  | 'PATCH_BACKUP_FAILED'
  | 'PATCH_PATH_TRAVERSAL'
  | 'PATCH_APPLY_FAILED';

/**
 * Validate that a file path stays within the workspace root.
 * Uses path.resolve + path.relative to detect traversal attempts.
 * Returns false for any absolute path or path that resolves outside workspaceRoot.
 */
export function validateWorkspacePath(workspaceRoot: string, filePath: string): boolean {
  if (path.isAbsolute(filePath)) {
    return false;
  }
  const resolvedRoot = path.resolve(workspaceRoot);
  const resolvedFile = path.resolve(workspaceRoot, filePath);
  const relative = path.relative(resolvedRoot, resolvedFile);
  // If relative path starts with '..' or is absolute, file escapes workspace
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}

/**
 * Applies patch hunks to workspace files.
 * PATCH-APPLY-ATOMIC-1: All selected files succeed or rollback is attempted on error.
 */
export class PatchApplicator {
  constructor(
    private readonly workspaceRoot: string,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Apply a patch to the workspace, respecting the hunk selection.
   * Uses atomic semantics with rollback: snapshot originals before writes,
   * roll back already-written files on failure.
   *
   * Phase 0: Validate all file paths (validateWorkspacePath)
   * Phase 1: Compute all new file contents (no writes)
   * Phase 2: Snapshot originals via readFile before any write
   * Phase 3: Write all files; on failure, roll back already-written files
   *
   * @param patch - The patch artifact
   * @param selection - Map of filePath → Set<hunkIndex> specifying which hunks to apply
   * @returns ApplyResult with success/failure info
   */
  async applyPatch(patch: Patch, selection: Map<string, Set<number>>): Promise<ApplyResult> {
    this.outputChannel.appendLine(
      `[PatchApplicator] Applying patch ${patch.artifactId} with ${selection.size} files`
    );

    // Phase 0: Validate all file paths before any I/O
    for (const file of patch.targetFiles) {
      const selectedHunks = selection.get(file.path);
      if (!selectedHunks || selectedHunks.size === 0) continue;

      if (!validateWorkspacePath(this.workspaceRoot, file.path)) {
        return {
          ok: false,
          error: {
            code: 'PATCH_PATH_TRAVERSAL',
            message: `Invalid file path: ${file.path} — path escapes workspace root.`
          }
        };
      }
    }

    // Phase 1: Compute all new file contents (no writes yet)
    const modifications: Array<{ filePath: string; newContent: string }> = [];

    try {
      for (const file of patch.targetFiles) {
        const selectedHunks = selection.get(file.path);
        if (!selectedHunks || selectedHunks.size === 0) {
          this.outputChannel.appendLine(`[PatchApplicator] Skipping file: ${file.path}`);
          continue;
        }

        const newContent = await this.applyHunksToFile(file, selectedHunks);
        modifications.push({ filePath: file.path, newContent });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[PatchApplicator] Pre-write error: ${errorMessage}`);
      return {
        ok: false,
        error: { code: this.classifyApplyError(error), message: errorMessage, details: error }
      };
    }

    // Phase 2: Snapshot originals before any write
    const originals = new Map<string, Uint8Array | null>();
    for (const mod of modifications) {
      const uri = vscode.Uri.file(path.join(this.workspaceRoot, mod.filePath));
      try {
        originals.set(mod.filePath, await vscode.workspace.fs.readFile(uri));
      } catch (error: unknown) {
        if ((error as { code?: string }).code === 'FileNotFound') {
          originals.set(mod.filePath, null); // new file
        } else {
          const message = error instanceof Error ? error.message : String(error);
          return {
            ok: false,
            error: { code: this.classifyApplyError(error), message, details: error }
          };
        }
      }
    }

    // Phase 3: Write all files; on any failure, rollback already-written files
    const written: string[] = [];
    try {
      for (const mod of modifications) {
        await this.writeFile(mod.filePath, mod.newContent);
        written.push(mod.filePath);
        this.outputChannel.appendLine(`[PatchApplicator] Applied: ${mod.filePath}`);
      }
    } catch (writeError) {
      const errorMessage = writeError instanceof Error ? writeError.message : String(writeError);
      this.outputChannel.appendLine(
        `[PatchApplicator] Write error: ${errorMessage}. Attempting rollback.`
      );

      // Rollback: re-write each successfully-written file back to its original content
      for (const filePath of written) {
        const original = originals.get(filePath);
        const uri = vscode.Uri.file(path.join(this.workspaceRoot, filePath));
        try {
          if (original === null || original === undefined) {
            // null = new file (delete it); undefined = not in snapshot (skip rollback)
            if (original === null) {
              await vscode.workspace.fs.delete(uri, { recursive: false, useTrash: false });
            }
          } else {
            await vscode.workspace.fs.writeFile(uri, original);
          }
          this.outputChannel.appendLine(`[PatchApplicator] Rolled back: ${filePath}`);
        } catch (rollbackError) {
          // Rollback write failed — log and surface backup path for manual restore
          this.outputChannel.appendLine(
            `[PatchApplicator] ROLLBACK FAILED for ${filePath}: ${rollbackError}. ` +
            `Restore manually from backup in .ai-collab-backups/.`
          );
        }
      }

      return {
        ok: false,
        error: {
          code: this.classifyApplyError(writeError),
          message: errorMessage,
          details: writeError
        }
      };
    }

    const appliedFiles = modifications.map(m => m.filePath);
    this.outputChannel.appendLine(
      `[PatchApplicator] Successfully applied patch to ${appliedFiles.length} files`
    );
    return { ok: true, appliedFiles };
  }

  /**
   * Apply selected hunks to a single file, returning the modified content.
   * Reads the file, applies hunks in order with cumulative line offset tracking.
   *
   * @param file - The patch file descriptor
   * @param selectedHunkIndices - Set of hunk indices to apply
   * @returns Modified file content as a string
   */
  private async applyHunksToFile(
    file: PatchFile,
    selectedHunkIndices: Set<number>
  ): Promise<string> {
    const filePath = path.join(this.workspaceRoot, file.path);
    const uri = vscode.Uri.file(filePath);

    let fileLines: string[];
    try {
      const content = await vscode.workspace.fs.readFile(uri);
      const text = Buffer.from(content).toString('utf-8');
      fileLines = text.split('\n');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const isNotFound =
        (error as { code?: string }).code === 'FileNotFound' ||
        message.includes('ENOENT') ||
        message.includes('FileNotFound') ||
        message.includes('not found') ||
        message.includes('EntryNotFound');
      if (isNotFound) {
        throw Object.assign(new Error(`File not found: ${file.path}`), { code: 'FileNotFound' });
      }
      const isPermission =
        (error as { code?: string }).code === 'NoPermissions' ||
        message.includes('EACCES') ||
        message.includes('EPERM') ||
        message.includes('Permission') ||
        message.includes('permission');
      if (isPermission) {
        throw Object.assign(new Error(`Permission denied: ${file.path}`), { code: 'NoPermissions' });
      }
      throw error;
    }

    const sortedIndices = Array.from(selectedHunkIndices).sort((a, b) => a - b);

    let offset = 0;
    for (const hunkIndex of sortedIndices) {
      const hunk = file.hunks[hunkIndex];
      if (hunk === undefined) {
        throw new Error(`Hunk index ${hunkIndex} out of range for file ${file.path}`);
      }

      if (!validateHunkRange(hunk, fileLines.length, offset)) {
        throw new Error(
          `Invalid hunk in ${file.path} at line ${hunk.oldRange.start + 1}: ` +
          `range [${hunk.oldRange.start + offset}, ${hunk.oldRange.start + offset + hunk.oldRange.count}] ` +
          `exceeds file length ${fileLines.length}`
        );
      }

      fileLines = this.applyHunk(fileLines, hunk, offset);
      offset = calculateLineOffset(file.hunks, hunkIndex + 1);
    }

    return fileLines.join('\n');
  }

  /**
   * Apply a single hunk to file lines.
   *
   * Uses hunk.oldRange.start (0-based line index) and hunk.oldRange.count
   * for the removal range, and hunk.newContent.split('\n') for insertion.
   */
  private applyHunk(
    fileLines: string[],
    hunk: PatchHunk,
    offset: number
  ): string[] {
    const adjustedStart = hunk.oldRange.start + offset;
    const result = [...fileLines];

    if (hunk.oldRange.count > 0) {
      result.splice(adjustedStart, hunk.oldRange.count);
    }

    if (hunk.newContent.length > 0) {
      const newLines = hunk.newContent.split('\n');
      result.splice(adjustedStart, 0, ...newLines);
    }

    return result;
  }

  /**
   * Write file content to workspace.
   */
  private async writeFile(relativePath: string, content: string): Promise<void> {
    const filePath = path.join(this.workspaceRoot, relativePath);
    const uri = vscode.Uri.file(filePath);

    try {
      const buffer = Buffer.from(content, 'utf-8');
      await vscode.workspace.fs.writeFile(uri, buffer);
      this.outputChannel.appendLine(`[PatchApplicator] Wrote file: ${relativePath}`);
    } catch (error) {
      throw new Error(`Failed to write file ${relativePath}: ${error}`);
    }
  }

  /**
   * Map unknown runtime failures into explicit extension-local error codes.
   * Checks error code property first (for both FileSystemError and plain errors),
   * then falls back to message-based classification.
   */
  private classifyApplyError(error: unknown): PatchApplyErrorCode {
    // Check error code property (set on plain errors thrown by applyHunksToFile
    // and on vscode.FileSystemError instances in production)
    const errorCode = (error as { code?: string }).code;
    if (errorCode === 'FileNotFound') return 'PATCH_FILE_NOT_FOUND';
    if (errorCode === 'NoPermissions') return 'PATCH_PERMISSION_DENIED';

    if (error instanceof Error) {
      if (error.message.includes('Invalid hunk range') || error.message.includes('Invalid hunk in')) return 'PATCH_INVALID_HUNK';
      if (error.message.includes('path escapes workspace')) return 'PATCH_PATH_TRAVERSAL';
      if (error.message.includes('conflict')) return 'PATCH_CONFLICT_DETECTED';
      if (error.message.includes('File not found')) return 'PATCH_FILE_NOT_FOUND';
      if (error.message.includes('Permission denied')) return 'PATCH_PERMISSION_DENIED';
    }

    return 'PATCH_APPLY_FAILED';
  }
}
