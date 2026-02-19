/**
 * Verification Run List View
 *
 * Tree data provider for the verification run list panel.
 * Displays run results grouped by state, with deterministic state badges.
 *
 * Law 3: The UI does not own run state transitions. Refresh triggers a new
 *         API call and the orchestrator's response is authoritative.
 * Law 4: API errors are surfaced as structured error tree items.
 *
 * WBS 18.2.x
 */

import * as vscode from 'vscode';
import type { RunResultType } from '@ai-collab/protocol';
import type { VerificationRunClient } from '../api/verification-run-client.js';
import { getRunStateDisplay } from './verification-run-state-model.js';
import { escapeHtml } from './webview-security.js';

/**
 * Tree item representing a single verification run.
 */
export class VerificationRunTreeItem extends vscode.TreeItem {
  constructor(public readonly run: RunResultType) {
    const display = getRunStateDisplay(run.state);
    super(
      `${display.icon} Run ${run.runId.slice(0, 8)}…`,
      vscode.TreeItemCollapsibleState.None
    );

    this.description = display.label;
    this.tooltip = buildRunTooltip(run);
    this.contextValue = `verification-run-${run.state}`;
    this.iconPath = new vscode.ThemeIcon(
      stateToThemeIconId(run.state),
      new vscode.ThemeColor(stateToThemeColorId(run.state))
    );
  }
}

/**
 * Tree item representing an error in the list view.
 */
class RunListErrorItem extends vscode.TreeItem {
  constructor(message: string) {
    super(message, vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon('error', new vscode.ThemeColor('errorForeground'));
    this.contextValue = 'run-list-error';
  }
}

/**
 * Tree data provider for verification run list.
 * Each call to getChildren makes a fresh API request (Law 3).
 */
export class VerificationRunListView
  implements vscode.TreeDataProvider<VerificationRunTreeItem | RunListErrorItem>
{
  private _onDidChangeTreeData = new vscode.EventEmitter<
    VerificationRunTreeItem | RunListErrorItem | undefined
  >();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(
    private readonly runClient: VerificationRunClient,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  getTreeItem(
    element: VerificationRunTreeItem | RunListErrorItem
  ): vscode.TreeItem {
    return element;
  }

  async getChildren(
    element?: VerificationRunTreeItem | RunListErrorItem
  ): Promise<(VerificationRunTreeItem | RunListErrorItem)[]> {
    // No children for leaf nodes
    if (element) {
      return [];
    }
    return [];
  }

  /**
   * Load runs for a session and refresh the tree.
   * Law 3: Calling this issues a new API request — no local state advancement.
   *
   * @param sessionId - Session to load runs for
   */
  async loadRunsForSession(
    sessionId: string
  ): Promise<(VerificationRunTreeItem | RunListErrorItem)[]> {
    const result = await this.runClient.listRunsForSession(sessionId);

    if (!result.ok) {
      this.outputChannel.appendLine(
        `[VerificationRunListView] Error loading runs: ${result.error.message}`
      );
      return [new RunListErrorItem(`Failed to load runs: ${result.error.message}`)];
    }

    // Sort newest first (Law 3: ordering is display-only, state from orchestrator)
    const sorted = [...result.data].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );

    return sorted.map(run => new VerificationRunTreeItem(run));
  }

  /**
   * Refresh the tree view.
   * Law 3: Callers must re-query the API for updated state.
   */
  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  /**
   * Dispose resources.
   */
  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}

/**
 * Builds a tooltip string for a run tree item.
 * @param run - Run result
 * @returns Tooltip markdown string
 */
function buildRunTooltip(run: RunResultType): string {
  const lines: string[] = [
    `Run ID: ${run.runId}`,
    `State: ${run.state}`,
    `Session: ${run.sessionId}`,
    `Decision: ${run.decisionArtifactId}`,
    `Started: ${run.startedAt}`,
  ];

  if (run.completedAt) {
    lines.push(`Completed: ${run.completedAt}`);
  }

  if (run.errorCode) {
    lines.push(`Error: ${run.errorCode}`);
  }

  const truncatedCount = run.outputs.filter(o => o.truncated).length;
  if (truncatedCount > 0) {
    lines.push(`Truncated outputs: ${truncatedCount}`);
  }

  return lines.join('\n');
}

/**
 * Maps a run state to a VS Code ThemeIcon id.
 * @param state - RunStateType value
 * @returns ThemeIcon id string
 */
function stateToThemeIconId(state: RunResultType['state']): string {
  switch (state) {
    case 'queued':   return 'clock';
    case 'running':  return 'sync~spin';
    case 'success':  return 'pass';
    case 'failure':  return 'error';
    case 'timeout':  return 'warning';
    case 'cancelled': return 'circle-slash';
  }
}

/**
 * Maps a run state to a VS Code ThemeColor id.
 * @param state - RunStateType value
 * @returns ThemeColor id string
 */
function stateToThemeColorId(state: RunResultType['state']): string {
  switch (state) {
    case 'queued':    return 'descriptionForeground';
    case 'running':   return 'statusBarItem.prominentBackground';
    case 'success':   return 'testing.iconPassed';
    case 'failure':   return 'testing.iconFailed';
    case 'timeout':   return 'editorWarning.foreground';
    case 'cancelled': return 'disabledForeground';
  }
}

/**
 * Renders a run state badge as an HTML string.
 * For use in webview-based detail panels.
 *
 * @param state - RunStateType value
 * @returns HTML badge string (XSS-safe)
 */
export function renderRunStateBadge(state: RunResultType['state']): string {
  const display = getRunStateDisplay(state);
  return `<span class="run-state-badge ${escapeHtml(display.badgeClass)}">${escapeHtml(display.icon)} ${escapeHtml(display.label)}</span>`;
}
