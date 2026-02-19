import * as vscode from 'vscode';

/**
 * Context file picker component.
 * Provides UI for selecting workspace files to include in orchestration context.
 */
export class ContextPicker {
  /**
   * Open file picker dialog and allow user to select workspace files.
   * Returns array of absolute file paths, or undefined if cancelled.
   *
   * @param sessionId - Current session ID (for logging)
   * @returns Selected file paths or undefined if cancelled
   */
  async selectFiles(sessionId: string): Promise<string[] | undefined> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
      vscode.window.showErrorMessage('No workspace folder open');
      return undefined;
    }

    const fileUris = await vscode.window.showOpenDialog({
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: true,
      defaultUri: workspaceFolder.uri,
      openLabel: 'Select Context Files',
      filters: {
        'Source Files': ['ts', 'js', 'tsx', 'jsx', 'json', 'md', 'py', 'rs', 'go', 'java'],
        'All Files': ['*']
      }
    });

    if (!fileUris || fileUris.length === 0) {
      return undefined;
    }

    return fileUris.map(uri => uri.fsPath);
  }
}
