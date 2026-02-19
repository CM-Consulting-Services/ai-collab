import * as vscode from 'vscode';
import type { SessionClient } from '../api/session-client.js';
import type { ConfigManager } from '../config/config-manager.js';
import { SessionTreeItem } from './session-tree-item.js';

/**
 * Tree item for state grouping (Active, Closed).
 */
class StateGroupItem extends vscode.TreeItem {
  constructor(
    public readonly state: 'open' | 'closed',
    label: string
  ) {
    super(label, vscode.TreeItemCollapsibleState.Expanded);
    this.contextValue = 'session-group';
  }
}

/**
 * Tree item for error display.
 */
class ErrorTreeItem extends vscode.TreeItem {
  constructor(message: string) {
    super(message, vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon('error', new vscode.ThemeColor('errorForeground'));
    this.contextValue = 'error';
  }
}

/**
 * Tree data provider for session list view.
 *
 * Displays sessions grouped by state (Active, Closed) and sorted by creation time (newest first).
 * Supports manual and automatic refresh.
 *
 * Per UF-12.1-1: Element union includes ErrorTreeItem for type safety
 * - TreeDataProvider generic: StateGroupItem | SessionTreeItem | ErrorTreeItem
 * - getChildren return type: (StateGroupItem | SessionTreeItem | ErrorTreeItem)[]
 */
export class SessionTreeProvider implements vscode.TreeDataProvider<StateGroupItem | SessionTreeItem | ErrorTreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<StateGroupItem | SessionTreeItem | ErrorTreeItem | undefined>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private autoRefreshTimer?: NodeJS.Timeout;

  constructor(
    private readonly sessionClient: SessionClient,
    private readonly configManager: ConfigManager,
    private readonly outputChannel: vscode.OutputChannel
  ) {
    this.setupAutoRefresh();
  }

  /**
   * Get tree items. Returns state group items at root level, session items as children.
   * Returns ErrorTreeItem on API failure (per UF-12.1-1).
   */
  async getChildren(element?: StateGroupItem | SessionTreeItem | ErrorTreeItem): Promise<(StateGroupItem | SessionTreeItem | ErrorTreeItem)[]> {
    if (!element) {
      // Root level: return state groups
      return [
        new StateGroupItem('open', 'Active Sessions'),
        new StateGroupItem('closed', 'Closed Sessions')
      ];
    }

    if (element instanceof StateGroupItem) {
      // State group level: return sessions for this state
      return this.getSessionsForState(element.state);
    }

    // Session level: no children
    return [];
  }

  /**
   * Get tree item representation for an element.
   * Per UF-12.1-1: accepts ErrorTreeItem in union.
   */
  getTreeItem(element: StateGroupItem | SessionTreeItem | ErrorTreeItem): vscode.TreeItem {
    return element;
  }

  /**
   * Refresh tree view data.
   */
  async refresh(): Promise<void> {
    this.outputChannel.appendLine(`[SessionTreeProvider] Refreshing session list at ${new Date().toISOString()}`);
    this._onDidChangeTreeData.fire(undefined);
  }

  /**
   * Dispose resources.
   */
  dispose(): void {
    if (this.autoRefreshTimer) {
      clearInterval(this.autoRefreshTimer);
    }
  }

  /**
   * Get sessions for a specific state, sorted by creation time (newest first).
   * Per UF-12.1-1: returns ErrorTreeItem on failure.
   */
  private async getSessionsForState(state: 'open' | 'closed'): Promise<(SessionTreeItem | ErrorTreeItem)[]> {
    const result = await this.sessionClient.listSessions();

    if (!result.ok) {
      this.outputChannel.appendLine(`[SessionTreeProvider] Error loading sessions: ${result.error.message}`);
      vscode.window.showErrorMessage(`Failed to load sessions: ${result.error.message}`);
      return [new ErrorTreeItem(`Failed to load sessions: ${result.error.message}`)];
    }

    // Filter by state
    const filtered = result.data.filter(s => s.state === state);

    // Sort by creation time (newest first) - per UF-12.1-4: parse dates and compare numbers
    const sorted = filtered.sort((a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return sorted.map(s => new SessionTreeItem(s, vscode.TreeItemCollapsibleState.None));
  }

  /**
   * Setup auto-refresh timer if enabled in config.
   *
   * CONFIG CHANGE BEHAVIOR (per UF-12.1-5 - Auto refresh configuration change):
   * - CHOSEN APPROACH: Requires reload for auto-refresh setting changes
   * - LIMITATION: Changes to autoRefresh require extension reload
   * - BETTER LONG-TERM: Subscribe to onDidChangeConfiguration and restart timer
   */
  private setupAutoRefresh(): void {
    const autoRefresh = this.configManager.getAutoRefresh();
    // Default to 30 seconds (30000ms) if no interval specified
    const interval = 30000;

    if (autoRefresh && interval > 0) {
      this.autoRefreshTimer = setInterval(() => {
        void this.refresh();
      }, interval);

      this.outputChannel.appendLine(`[SessionTreeProvider] Auto-refresh enabled (interval: ${interval}ms)`);
    }
  }
}
