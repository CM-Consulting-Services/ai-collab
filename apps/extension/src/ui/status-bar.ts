import * as vscode from 'vscode';
import { ConnectionState } from '../types';

/**
 * Status bar controller interface
 */
export interface StatusBarController {
  setConnectionState(state: ConnectionState): void;
}

/**
 * Create and initialize the status bar controller
 * Returns controller object that owns the StatusBarItem
 */
export function createStatusBarController(context: vscode.ExtensionContext): StatusBarController {
  // Create status bar item (right side, high priority)
  const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100
  );

  // Set click action
  statusBarItem.command = 'ai-collab.showConnectionStatus';
  statusBarItem.tooltip = 'AI Collaboration Service Status (click for details)';

  // Set initial state: disconnected (connection check in WBS 11.2.6)
  setConnectionStateInternal(statusBarItem, ConnectionState.Disconnected);

  // Show immediately
  statusBarItem.show();

  // Register for disposal
  context.subscriptions.push(statusBarItem);

  // Return controller interface (not the StatusBarItem itself)
  return {
    setConnectionState(state: ConnectionState): void {
      setConnectionStateInternal(statusBarItem, state);
    }
  };
}

/**
 * Internal helper to update status bar item based on connection state
 */
function setConnectionStateInternal(
  statusBarItem: vscode.StatusBarItem,
  state: ConnectionState
): void {
  switch (state) {
    case ConnectionState.Connected:
      statusBarItem.text = '$(check) AI Collab: Connected';
      statusBarItem.backgroundColor = undefined; // Default (no color)
      break;

    case ConnectionState.Disconnected:
      statusBarItem.text = '$(circle-slash) AI Collab: Disconnected';
      statusBarItem.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.warningBackground'
      );
      break;

    case ConnectionState.Connecting:
      statusBarItem.text = '$(sync~spin) AI Collab: Connecting...';
      statusBarItem.backgroundColor = undefined; // Default (no color)
      break;
  }
}
