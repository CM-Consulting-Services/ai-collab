import * as vscode from 'vscode';

/**
 * Singleton output channel for error details.
 * UF-12.4-3: Create one output channel and reuse it (no resource leak).
 */
let channel: vscode.OutputChannel | undefined;

/**
 * Gets or creates the singleton error details output channel.
 * @returns The error details output channel
 */
export function getErrorsChannel(): vscode.OutputChannel {
  if (!channel) {
    channel = vscode.window.createOutputChannel('AI Collab Errors');
  }
  return channel;
}
