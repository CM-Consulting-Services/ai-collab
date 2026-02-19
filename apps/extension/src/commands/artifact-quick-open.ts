import type { Artifact, ArtifactTypeValue } from '@ai-collab/protocol';
import * as vscode from 'vscode';

interface QuickPickItemWithArtifact extends vscode.QuickPickItem {
  artifactId: string;
  version: number;
}

const typeIcons: Record<ArtifactTypeValue, string> = {
  plan: 'list-ordered',
  critique: 'comment-discussion',
  decision: 'check',
  patch: 'diff'
};

/**
 * Opens a VS Code QuickPick for selecting an artifact from the given list.
 * Artifacts are sorted newest-first. Selecting an item calls openArtifact.
 *
 * @param artifacts - List of artifacts to display
 * @param openArtifact - Callback to open the selected artifact
 */
export async function artifactQuickOpen(
  artifacts: Artifact[],
  openArtifact: (artifactId: string, version: number) => Promise<void>
): Promise<void> {
  if (artifacts.length === 0) {
    await vscode.window.showInformationMessage('No artifacts in current session.');
    return;
  }

  // Sort newest first
  const sorted = artifacts.slice().sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const items: QuickPickItemWithArtifact[] = sorted.map((artifact) => {
    const icon = typeIcons[artifact.artifactType] ?? 'file';
    const timestamp = new Date(artifact.createdAt).toLocaleTimeString();
    return {
      label: `$(${icon}) ${artifact.artifactId}`,
      description: `v${artifact.version} — ${timestamp}`,
      detail: artifact.artifactType,
      artifactId: artifact.artifactId,
      version: artifact.version
    };
  });

  const selected = await vscode.window.showQuickPick(items, {
    placeHolder: 'Search artifacts by ID...',
    matchOnDescription: false,
    matchOnDetail: false
  });

  if (selected) {
    await openArtifact(selected.artifactId, selected.version);
  }
}
