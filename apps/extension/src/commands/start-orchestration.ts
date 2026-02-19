import * as vscode from 'vscode';
import type { OrchestrationFormView } from '../views/orchestration-form-view.js';
import type { OrchestrationProgressView } from '../views/orchestration-progress-view.js';

/**
 * Command: Start Orchestration
 * Opens orchestration form for active session.
 * Progress view is opened automatically after successful form submission.
 */
export function registerStartOrchestrationCommand(
  context: vscode.ExtensionContext,
  formView: OrchestrationFormView,
  progressView: OrchestrationProgressView,
  outputChannel: vscode.OutputChannel
): vscode.Disposable {
  return vscode.commands.registerCommand('ai-collab.startOrchestration', async () => {
    // TODO: Get active session from session tree view
    // For now, use placeholder session ID
    const sessionId = 'placeholder-session-id';

    try {
      await formView.show(sessionId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      outputChannel.appendLine(`[StartOrchestration] Error: ${message}`);
      vscode.window.showErrorMessage(`Failed to open orchestration form: ${message}`);
    }
  });
}
