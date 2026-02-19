import * as vscode from 'vscode';
import type { PatchHunk } from '@ai-collab/protocol';

/**
 * Create a virtual (in-memory) text document for diff display.
 *
 * KNOWN LIMITATION: openTextDocument({ content }) creates untitled buffers.
 * VS Code may show "Do you want to save?" on close.
 * Fix (TextDocumentContentProvider) deferred to follow-up WBS.
 *
 * @param content - The text content for the document
 * @param language - The language identifier (e.g., 'typescript')
 * @returns A VS Code text document
 */
export async function createVirtualDocument(content: string, language: string): Promise<vscode.TextDocument> {
  return vscode.workspace.openTextDocument({ content, language });
}

/**
 * Extract old content lines from a hunk.
 *
 * @param hunk - The patch hunk
 * @returns Array of lines from oldContent
 */
export function extractOldContent(hunk: PatchHunk): string[] {
  return hunk.oldContent.split('\n');
}

/**
 * Extract new content lines from a hunk.
 *
 * @param hunk - The patch hunk
 * @returns Array of lines from newContent
 */
export function extractNewContent(hunk: PatchHunk): string[] {
  return hunk.newContent.split('\n');
}

/**
 * Generate a unified diff string representation of a hunk.
 *
 * @param hunk - The patch hunk
 * @returns Unified diff header + content lines
 */
export function generateHunkDiffString(hunk: PatchHunk): string {
  const header = `@@ -${hunk.oldRange.start},${hunk.oldRange.count} +${hunk.newRange.start},${hunk.newRange.count} @@`;
  const oldLines = hunk.oldContent.split('\n').map(l => `-${l}`).join('\n');
  const newLines = hunk.newContent.split('\n').map(l => `+${l}`).join('\n');
  return `${header}\n${oldLines}\n${newLines}`;
}

/**
 * Generate virtual documents for old and new content of a hunk, for diff display.
 *
 * @param hunk - The patch hunk
 * @param language - The language identifier for syntax highlighting
 * @returns Object with oldDoc and newDoc virtual text documents
 */
export async function generateHunkDiff(
  hunk: PatchHunk,
  language: string
): Promise<{ oldDoc: vscode.TextDocument; newDoc: vscode.TextDocument }> {
  const oldDoc = await createVirtualDocument(hunk.oldContent, language);
  const newDoc = await createVirtualDocument(hunk.newContent, language);
  return { oldDoc, newDoc };
}
