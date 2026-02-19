import * as vscode from 'vscode';
import type { Patch } from '@ai-collab/protocol';
import { PatchPreviewView } from '../views/patch-preview-view.js';

/**
 * Command handler for previewing what a patch would do, without applying it.
 *
 * @param patch - The patch artifact to preview
 * @param selection - Map of filePath → Set<hunkIndex> for which hunks to preview
 * @param workspaceRoot - Absolute path to the workspace root
 * @param outputChannel - Output channel for logging
 */
export async function previewPatchCommand(
  patch: Patch,
  selection: Map<string, Set<number>>,
  workspaceRoot: string,
  outputChannel: vscode.OutputChannel
): Promise<void> {
  const previewView = new PatchPreviewView(workspaceRoot, outputChannel);
  await previewView.showPreview(patch, selection);
}
