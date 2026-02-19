import * as vscode from 'vscode';
import { VerificationRunSubmitView } from '../views/verification-run-submit-view.js';

/**
 * Command: Start Verification Run
 *
 * Opens the verification run submission panel for a specific decision artifact.
 * Can be invoked from the command palette (with prompt for inputs) or from a
 * session context menu where artifact context is already available.
 *
 * Law 3: The command collects only the artifact reference; policy/allowlist
 *         enforcement belongs entirely to the service layer.
 */
export function registerStartVerificationRunCommand(
  context: vscode.ExtensionContext,
  submitView: VerificationRunSubmitView,
  outputChannel: vscode.OutputChannel
): vscode.Disposable {
  return vscode.commands.registerCommand(
    'ai-collab.startVerificationRun',
    async (
      sessionId?: string,
      decisionArtifactId?: string,
      decisionVersion?: number
    ) => {
      outputChannel.appendLine('[AI Collab] Command invoked: startVerificationRun');

      try {
        // When invoked from the command palette (no arguments), prompt the user.
        const resolvedSessionId = sessionId ?? await promptSessionId();
        if (!resolvedSessionId) {
          return; // User cancelled
        }

        const resolvedArtifactId = decisionArtifactId ?? await promptArtifactId();
        if (!resolvedArtifactId) {
          return; // User cancelled
        }

        const resolvedVersion = decisionVersion ?? await promptDecisionVersion();
        if (resolvedVersion === undefined) {
          return; // User cancelled
        }

        await submitView.show(resolvedSessionId, resolvedArtifactId, resolvedVersion);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        outputChannel.appendLine(`[StartVerificationRun] Error: ${message}`);
        void vscode.window.showErrorMessage(`Failed to open verification run panel: ${message}`);
      }
    }
  );
}

/**
 * Prompts the user to enter a session ID when none is supplied by the caller.
 */
async function promptSessionId(): Promise<string | undefined> {
  return vscode.window.showInputBox({
    prompt: 'Enter the session ID',
    placeHolder: 'e.g. 123e4567-e89b-12d3-a456-426614174000',
    validateInput: (value) => {
      if (!value || value.trim().length === 0) {
        return 'Session ID is required';
      }
      return undefined;
    },
  });
}

/**
 * Prompts the user to enter a decision artifact ID when none is supplied by the caller.
 */
async function promptArtifactId(): Promise<string | undefined> {
  return vscode.window.showInputBox({
    prompt: 'Enter the decision artifact ID',
    placeHolder: 'e.g. 123e4567-e89b-12d3-a456-426614174000',
    validateInput: (value) => {
      if (!value || value.trim().length === 0) {
        return 'Artifact ID is required';
      }
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(value.trim())) {
        return 'Artifact ID must be a valid UUID';
      }
      return undefined;
    },
  });
}

/**
 * Prompts the user to enter the decision artifact version.
 */
async function promptDecisionVersion(): Promise<number | undefined> {
  const raw = await vscode.window.showInputBox({
    prompt: 'Enter the decision artifact version',
    placeHolder: 'e.g. 1',
    validateInput: (value) => {
      const n = parseInt(value, 10);
      if (!value || value.trim().length === 0 || isNaN(n) || n < 1 || !Number.isInteger(n)) {
        return 'Version must be a positive integer';
      }
      return undefined;
    },
  });
  if (raw === undefined) return undefined;
  return parseInt(raw, 10);
}
