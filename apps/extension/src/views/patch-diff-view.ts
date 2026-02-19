import * as vscode from 'vscode';
import type { PatchFile, PatchHunk } from '@ai-collab/protocol';
import { generateHunkDiff } from '../utils/diff-generator.js';

/**
 * Shows VS Code diff view for a specific patch hunk.
 */
export class PatchDiffView {
  /**
   * Display side-by-side diff view for a hunk.
   * PATCH-DIFF-DISPLAY-1: Creates virtual docs from hunk old/new content.
   *
   * @param file - The patch file containing the hunk
   * @param hunk - The specific hunk to display
   */
  async showHunkDiff(file: PatchFile, hunk: PatchHunk): Promise<void> {
    const language = this.detectLanguage(file.path);
    const { oldDoc, newDoc } = await generateHunkDiff(hunk, language);

    const title = `Hunk diff: ${file.path}`;
    await vscode.commands.executeCommand(
      'vscode.diff',
      oldDoc.uri,
      newDoc.uri,
      title,
      { preview: true }
    );
  }

  /**
   * Detect VS Code language identifier from a file path extension.
   *
   * @param filePath - The file path to inspect
   * @returns VS Code language identifier string
   */
  detectLanguage(filePath: string): string {
    const ext = filePath.split('.').pop() ?? '';
    const languageMap: Record<string, string> = {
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
    return languageMap[ext] ?? 'plaintext';
  }
}
