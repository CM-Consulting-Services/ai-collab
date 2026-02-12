import * as vscode from 'vscode';
import { registerCommands } from './commands';
import { createStatusBarController } from './ui/status-bar';

/**
 * Runtime state owner - created in activate(), owns all disposable resources
 */
interface ExtensionRuntime {
  outputChannel: vscode.OutputChannel;
  statusBarController: {
    setConnectionState: (state: ConnectionState) => void;
  };
}

import { ConnectionState } from './types';

let runtime: ExtensionRuntime | undefined;

/**
 * Extension activation hook
 * Called when VS Code loads the extension (onStartupFinished)
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
  try {
    // Create output channel for logging
    const outputChannel = vscode.window.createOutputChannel('AI Collaboration');
    context.subscriptions.push(outputChannel);

    outputChannel.appendLine('[AI Collab] Extension activating...');

    // Register commands (pass output channel as dependency)
    registerCommands(context, outputChannel);
    outputChannel.appendLine('[AI Collab] Commands registered');

    // Create status bar controller (pass context as dependency)
    const statusBarController = createStatusBarController(context);
    outputChannel.appendLine('[AI Collab] Status bar initialized');

    // Store runtime state
    runtime = {
      outputChannel,
      statusBarController
    };

    outputChannel.appendLine('[AI Collab] Extension activated successfully');
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const outputChannel = vscode.window.createOutputChannel('AI Collaboration');
    outputChannel.appendLine(`[AI Collab] Activation failed: ${errorMessage}`);
    vscode.window.showErrorMessage(`AI Collab extension failed to activate: ${errorMessage}`);
    throw error;
  }
}

/**
 * Extension deactivation hook
 * Called when VS Code unloads the extension
 */
export function deactivate(): void {
  if (runtime?.outputChannel) {
    runtime.outputChannel.appendLine('[AI Collab] Extension deactivating...');
    // Cleanup handled automatically via context.subscriptions
  }
  runtime = undefined;
}
