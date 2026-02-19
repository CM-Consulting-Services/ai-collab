import * as vscode from 'vscode';
import * as path from 'path';
import type { Patch, PatchFile } from '@ai-collab/protocol';
import { calculateLineOffset, validateHunkRange } from '../utils/hunk-calculator.js';

interface PreviewEntry {
  filePath: string;
  original: string;
  modified: string;
  language: string;
}

interface PreviewResult {
  ok: boolean;
  previews?: PreviewEntry[];
  error?: { message: string };
}

/**
 * Read-only preview of patch application results.
 * PATCH-PREVIEW-READONLY-1: Reads files but does NOT call write operations.
 *
 * NOTE: Does NOT extend PatchApplicator — preview must not inherit write capability.
 * PatchApplicator.workspaceRoot is private; this class has its own hunk application logic.
 */
export class PatchPreviewView {
  constructor(
    private readonly workspaceRoot: string,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Show a read-only diff preview of what the patch would do.
   *
   * @param patch - The patch artifact
   * @param selection - Map of filePath → Set<hunkIndex> specifying which hunks to preview
   */
  async showPreview(patch: Patch, selection: Map<string, Set<number>>): Promise<void> {
    const previewResult = await this.computePreview(patch, selection);

    if (!previewResult.ok || !previewResult.previews) {
      const errorMsg = previewResult.error?.message ?? 'Unknown error';
      await vscode.window.showWarningMessage(`Preview failed: ${errorMsg}`);
      return;
    }

    for (const preview of previewResult.previews) {
      const originalDoc = await vscode.workspace.openTextDocument({
        content: preview.original,
        language: preview.language
      });
      const previewDoc = await vscode.workspace.openTextDocument({
        content: preview.modified,
        language: preview.language
      });
      await vscode.commands.executeCommand(
        'vscode.diff',
        originalDoc.uri,
        previewDoc.uri,
        `Preview: ${preview.filePath}`,
        { preview: true }
      );
    }
  }

  /**
   * Compute the preview without writing any files.
   * PATCH-PREVIEW-READONLY-1: Only reads; never writes.
   */
  private async computePreview(
    patch: Patch,
    selection: Map<string, Set<number>>
  ): Promise<PreviewResult> {
    const previews: PreviewEntry[] = [];

    try {
      for (const file of patch.targetFiles) {
        const selectedHunks = selection.get(file.path);
        if (!selectedHunks || selectedHunks.size === 0) continue;

        const filePath = path.join(this.workspaceRoot, file.path);
        const uri = vscode.Uri.file(filePath);

        let original = '';
        try {
          const content = await vscode.workspace.fs.readFile(uri);
          original = Buffer.from(content).toString('utf-8');
        } catch {
          original = '';
        }

        const modified = this.applyHunksToContent(original, file, selectedHunks);
        const language = this.detectLanguage(file.path);

        previews.push({ filePath: file.path, original, modified, language });
      }

      return { ok: true, previews };
    } catch (e) {
      return {
        ok: false,
        error: { message: e instanceof Error ? e.message : String(e) }
      };
    }
  }

  /**
   * Apply hunks to file content in memory — no file writes.
   */
  private applyHunksToContent(
    content: string,
    file: PatchFile,
    selectedHunks: Set<number>
  ): string {
    let fileLines = content.split('\n');
    const sortedIndices = Array.from(selectedHunks).sort((a, b) => a - b);

    let offset = 0;
    for (const hunkIndex of sortedIndices) {
      const hunk = file.hunks[hunkIndex];
      if (hunk === undefined) continue;

      if (!validateHunkRange(hunk, fileLines.length, offset)) continue;

      const adjustedStart = hunk.oldRange.start + offset;

      if (hunk.oldRange.count > 0) {
        fileLines.splice(adjustedStart, hunk.oldRange.count);
      }

      if (hunk.newContent.length > 0) {
        const newLines = hunk.newContent.split('\n');
        fileLines.splice(adjustedStart, 0, ...newLines);
      }

      offset = calculateLineOffset(file.hunks, hunkIndex + 1);
    }

    return fileLines.join('\n');
  }

  private detectLanguage(filePath: string): string {
    const ext = filePath.split('.').pop() ?? '';
    const langMap: Record<string, string> = {
      ts: 'typescript',
      tsx: 'typescriptreact',
      js: 'javascript',
      jsx: 'javascriptreact',
      json: 'json',
      md: 'markdown',
      py: 'python',
      rs: 'rust',
      go: 'go'
    };
    return langMap[ext] ?? 'plaintext';
  }
}
