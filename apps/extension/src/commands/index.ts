import * as vscode from 'vscode';

// Export new command registrations
export { registerCreateSessionCommand } from './create-session.js';
export { registerRefreshSessionsCommand } from './refresh-sessions.js';
export { registerStartOrchestrationCommand } from './start-orchestration.js';
export { artifactQuickOpen } from './artifact-quick-open.js';
export { registerStartVerificationRunCommand } from './start-verification-run.js';
export { registerCreateDecisionUpdateFromRunCommand } from './create-decision-update-from-run.js';

/**
 * Command definition for table-driven registration
 */
interface CommandDefinition {
  id: string;
  title: string;
  handler: () => Promise<void>;
}

/**
 * Register all AI Collab extension commands
 * Uses table-driven approach to reduce duplication
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  outputChannel: vscode.OutputChannel
): void {
  // Command registry table
  const commands: CommandDefinition[] = [
    {
      id: 'ai-collab.createSession',
      title: 'Create Session',
      handler: async () => {
        outputChannel.appendLine('[AI Collab] Command invoked: createSession');
        await vscode.window.showInformationMessage(
          'AI Collab: Create Session (Not implemented yet - WBS 11.2+)'
        );
      }
    },
    {
      id: 'ai-collab.startOrchestration',
      title: 'Start Orchestration',
      handler: async () => {
        outputChannel.appendLine('[AI Collab] Command invoked: startOrchestration');
        await vscode.window.showInformationMessage(
          'AI Collab: Start Orchestration (Not implemented yet - WBS 11.2+)'
        );
      }
    },
    {
      id: 'ai-collab.viewArtifact',
      title: 'View Artifact',
      handler: async () => {
        outputChannel.appendLine('[AI Collab] Command invoked: viewArtifact');
        await vscode.window.showInformationMessage(
          'AI Collab: View Artifact (Not implemented yet - WBS 11.2+)'
        );
      }
    },
    {
      id: 'ai-collab.applyPatch',
      title: 'Apply Patch',
      handler: async () => {
        outputChannel.appendLine('[AI Collab] Command invoked: applyPatch');
        await vscode.window.showInformationMessage(
          'AI Collab: Apply Patch (Not implemented yet - WBS 11.2+)'
        );
      }
    },
    {
      id: 'ai-collab.showConnectionStatus',
      title: 'Show Connection Status',
      handler: async () => {
        outputChannel.appendLine('[AI Collab] Command invoked: showConnectionStatus');
        outputChannel.show(true); // Show output channel (preserveFocus=true)
      }
    }
  ];

  // Register all commands from table
  for (const cmd of commands) {
    const disposable = vscode.commands.registerCommand(cmd.id, cmd.handler);
    context.subscriptions.push(disposable);
  }
}
