import * as vscode from 'vscode';
import type { SessionTreeProvider } from '../views/session-tree-provider.js';

/**
 * Command handler for manual session list refresh.
 */
export function registerRefreshSessionsCommand(
  context: vscode.ExtensionContext,
  treeProvider: SessionTreeProvider
): vscode.Disposable {
  return vscode.commands.registerCommand('ai-collab.refreshSessions', async () => {
    await treeProvider.refresh();
  });
}
