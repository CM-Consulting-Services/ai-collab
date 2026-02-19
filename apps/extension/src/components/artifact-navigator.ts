import * as vscode from 'vscode';
import type { ArtifactSummary } from '@ai-collab/protocol';

/**
 * Artifact navigation handler.
 *
 * Handles navigation from completion view to artifact detail views.
 * Currently shows placeholder notification (artifact detail views TBD).
 */
export class ArtifactNavigator {
  constructor(
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Navigate to artifact detail view.
   *
   * @param artifact - Artifact summary from OrchestrationResponse
   */
  async navigateToArtifact(artifact: ArtifactSummary): Promise<void> {
    this.outputChannel.appendLine(
      `[ArtifactNavigator] Navigate to artifact: ${artifact.artifactId} (${artifact.artifactType})`
    );

    // TODO: Open artifact detail view when implemented
    // For now, show placeholder notification
    const action = await vscode.window.showInformationMessage(
      `Artifact: ${artifact.artifactType} (v${artifact.version})`,
      'Copy ID'
    );

    if (action === 'Copy ID') {
      await vscode.env.clipboard.writeText(artifact.artifactId);
      vscode.window.showInformationMessage('Artifact ID copied to clipboard');
    }
  }

  /**
   * Get artifact type display name.
   *
   * @param artifactType - Artifact type
   * @returns Display name
   */
  getArtifactDisplayName(artifactType: ArtifactSummary['artifactType']): string {
    const names: Record<ArtifactSummary['artifactType'], string> = {
      plan: 'Plan',
      critique: 'Critique',
      decision: 'Decision',
      patch: 'Patch'
    };

    return names[artifactType];
  }
}
