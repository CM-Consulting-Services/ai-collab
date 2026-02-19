import * as vscode from 'vscode';
import type { FilesystemPort } from './ports.js';

/**
 * VS Code filesystem adapter.
 * Implements FilesystemPort using VS Code API.
 *
 * F-006 Fix: Adapter pattern for VS Code filesystem.
 * B-1 Fix (WBS 15.2.2): readFileAsString checks open TextDocuments before
 * falling back to disk, so unsaved changes are captured in context.
 */
export class VSCodeFilesystem implements FilesystemPort {
  /**
   * Read file content as UTF-8 string.
   * B-1 fix: Checks open (possibly unsaved) documents first.
   * If the file is open in an editor, returns TextDocument.getText()
   * which includes unsaved changes. Falls back to disk read otherwise.
   */
  async readFileAsString(absolutePath: string): Promise<string> {
    const uri = vscode.Uri.file(absolutePath);

    // B-1 fix: check open TextDocuments before falling back to disk read
    const openDoc = vscode.workspace.textDocuments.find(
      doc => doc.uri.toString() === uri.toString()
    );
    if (openDoc) {
      return openDoc.getText();
    }

    // Fall back to disk read for files not open in editor
    const bytes = await vscode.workspace.fs.readFile(uri);
    return Buffer.from(bytes).toString('utf-8');
  }

  async stat(absolutePath: string): Promise<{ size: number }> {
    const uri = vscode.Uri.file(absolutePath);
    const fileStat = await vscode.workspace.fs.stat(uri);
    return { size: fileStat.size };
  }

  /**
   * Discover files matching the given glob patterns.
   * Uses vscode.workspace.findFiles() — the only place in the codebase
   * allowed to call this API (service layer routes through this adapter).
   *
   * @param include Glob pattern for files to include
   * @param exclude Array of glob patterns to exclude
   * @param maxFiles Maximum number of results to return
   * @returns Absolute file paths for matched files
   */
  async discoverFiles(include: string, exclude: string[], maxFiles: number): Promise<string[]> {
    // Build a single exclude glob pattern from the array
    const excludePattern = exclude.length > 0
      ? `{${exclude.join(',')}}`
      : undefined;

    const uris = await vscode.workspace.findFiles(
      include,
      excludePattern,
      maxFiles
    );

    return uris.map(uri => uri.fsPath);
  }
}
