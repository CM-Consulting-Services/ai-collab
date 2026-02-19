import * as vscode from 'vscode';
import type { SessionClient } from '../api/session-client.js';
import type { SessionTreeProvider } from '../views/session-tree-provider.js';
import { requireOnline } from './require-online.js';
import { displayError } from '../errors/index.js';

/**
 * Command handler for session creation.
 *
 * Opens input dialog for optional metadata, calls API client, refreshes tree view.
 * Note: Current API client does not support metadata parameter (to be enhanced in future WBS).
 * WBS 12.4.x: Added offline gating and error display.
 */
export function registerCreateSessionCommand(
  context: vscode.ExtensionContext,
  sessionClient: SessionClient,
  treeProvider: SessionTreeProvider,
  outputChannel: vscode.OutputChannel
): vscode.Disposable {
  return vscode.commands.registerCommand('ai-collab.createSession', async () => {
    // WBS 12.4.x: Check online status before API call
    if (!requireOnline()) {
      return;
    }

    // Future enhancement: Prompt for optional metadata
    // For now, create session without metadata (API client limitation)

    // Call API
    outputChannel.appendLine(`[CreateSession] Creating session`);
    const result = await sessionClient.createSession();

    if (!result.ok) {
      outputChannel.appendLine(`[CreateSession] Error: ${result.error.message}`);
      // WBS 12.4.x: Use error display utility with retry action
      await displayError(result.error, {
        operation: 'Create Session',
        retryAction: async () => {
          // Re-execute the command on retry
          await vscode.commands.executeCommand('ai-collab.createSession');
        }
      });
      return;
    }

    // Success
    outputChannel.appendLine(`[CreateSession] Created session: ${result.data.sessionId}`);
    vscode.window.showInformationMessage(`Session created: ${result.data.sessionId}`);

    // Refresh tree view
    await treeProvider.refresh();

    // TODO (WBS 12.2.x): Open session detail view
  });
}
