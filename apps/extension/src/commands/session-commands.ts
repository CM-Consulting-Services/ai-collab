import * as vscode from 'vscode';
import type { SessionType } from '@ai-collab/protocol';
import type { SessionClient } from '../api/session-client.js';
import type { SessionTreeProvider } from '../views/session-tree-provider.js';
import type { SessionDetailView } from '../views/session-detail-view.js';
import type { INotificationService } from '../services/notification-service.js';
import { isSessionActionAvailable, truncateSessionId, formatUnknownError } from '../shared/session-ui.js';
import { requireOnline } from './require-online.js';
import { displayError } from '../errors/index.js';

/**
 * Registers session-related commands.
 * Context menu commands use session tree items as arguments.
 */
export function registerSessionCommands(
  context: vscode.ExtensionContext,
  sessionClient: SessionClient,
  sessionTreeProvider: SessionTreeProvider,
  sessionDetailView: SessionDetailView,
  notificationService: INotificationService,
  outputChannel: vscode.OutputChannel,
  isOnline: () => boolean
): void {
  // View Session Details
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'ai-collab.viewSessionDetails',
      async (sessionOrTreeItem?: SessionType | { session: SessionType }) => {
        try {
          // Extract session from tree item or use directly
          const session = sessionOrTreeItem && 'session' in sessionOrTreeItem
            ? sessionOrTreeItem.session
            : sessionOrTreeItem;

          if (!session) {
            vscode.window.showErrorMessage('No session selected');
            return;
          }

          // WBS 12.4.x: Use requireOnline() for offline gating
          if (!requireOnline()) {
            return;
          }

          if (!isSessionActionAvailable('viewDetails', session, true)) {
            vscode.window.showWarningMessage('Action unavailable');
            return;
          }

          await sessionDetailView.showWebview(session.sessionId);
        } catch (err: unknown) {
          const errorMessage = formatUnknownError(err);
          outputChannel.appendLine(`[Session Commands] Failed to view details: ${errorMessage}`);
          vscode.window.showErrorMessage(`Unable to view details: ${errorMessage}`);
        }
      }
    )
  );

  // Close Session
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'ai-collab.closeSession',
      async (sessionOrTreeItem?: SessionType | { session: SessionType }) => {
        try {
          // Extract session from tree item or use directly
          const session = sessionOrTreeItem && 'session' in sessionOrTreeItem
            ? sessionOrTreeItem.session
            : sessionOrTreeItem;

          if (!session) {
            vscode.window.showErrorMessage('No session selected');
            return;
          }

          // WBS 12.4.x: Use requireOnline() for offline gating
          if (!requireOnline()) {
            return;
          }

          if (!isSessionActionAvailable('closeSession', session, true)) {
            vscode.window.showWarningMessage('Session already closed');
            return;
          }

          const result = await sessionClient.closeSession(session.sessionId);
          if (!result.ok) {
            // WBS 12.4.x: Use error display utility
            await displayError(result.error, {
              operation: 'Close Session',
              resourceId: session.sessionId,
              retryAction: async () => {
                await vscode.commands.executeCommand('ai-collab.closeSession', sessionOrTreeItem);
              }
            });
            return;
          }

          notificationService.showSessionEvent({ type: 'closed', sessionId: session.sessionId });
          await sessionTreeProvider.refresh();
        } catch (err: unknown) {
          const errorMessage = formatUnknownError(err);
          outputChannel.appendLine(`[Session Commands] Failed to close session: ${errorMessage}`);
          vscode.window.showErrorMessage(`Unable to close session: ${errorMessage}`);
        }
      }
    )
  );

  // Copy Session ID
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'ai-collab.copySessionId',
      async (sessionOrTreeItem?: SessionType | { session: SessionType }) => {
        try {
          // Extract session from tree item or use directly
          const session = sessionOrTreeItem && 'session' in sessionOrTreeItem
            ? sessionOrTreeItem.session
            : sessionOrTreeItem;

          if (!session) {
            vscode.window.showErrorMessage('No session selected');
            return;
          }

          await vscode.env.clipboard.writeText(session.sessionId);
          vscode.window.showInformationMessage(`Copied session ID: ${truncateSessionId(session.sessionId)}`);
        } catch (err: unknown) {
          const errorMessage = formatUnknownError(err);
          outputChannel.appendLine(`[Session Commands] Failed to copy ID: ${errorMessage}`);
          vscode.window.showErrorMessage(`Unable to copy: ${errorMessage}`);
        }
      }
    )
  );
}
