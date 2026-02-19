import * as vscode from 'vscode';
import type { SessionType } from '@ai-collab/protocol';
import { truncateSessionId, getSessionStatePresentation } from '../shared/session-ui.js';

/**
 * Tree item representing a session in the session list view.
 * Uses shared helpers for consistent presentation across UI components.
 */
export class SessionTreeItem extends vscode.TreeItem {
  constructor(
    public readonly session: SessionType,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState
  ) {
    super(truncateSessionId(session.sessionId), collapsibleState);

    // Use shared helper for state presentation
    const presentation = getSessionStatePresentation(session.state);

    this.tooltip = `Session: ${session.sessionId}\nCreated: ${session.createdAt}\nState: ${presentation.label}\n${presentation.tooltip}`;
    this.description = formatTimestamp(session.createdAt);

    // Use icon from shared helper (avoid ThemeColor per UF resolution)
    this.iconPath = new vscode.ThemeIcon(presentation.icon);

    // Set contextValue for context menu (VS Code convention)
    this.contextValue = 'session';

    // Store session ID for command arguments
    this.id = session.sessionId;
  }
}

/**
 * Format ISO timestamp as relative time (e.g., "2 hours ago").
 */
function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
