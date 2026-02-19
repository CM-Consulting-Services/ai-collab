import * as vscode from 'vscode';
import type { Patch, PatchFile } from '@ai-collab/protocol';
import { HunkSelector } from '../components/hunk-selector.js';
import { PatchDiffView } from './patch-diff-view.js';

// ISP: minimal shape — only checks what the handler needs
interface ReviewPanelMessage {
  command: string;
  filePath?: string;
  hunkIndex?: number;
}

// DRY: defined once, used for every onDidReceiveMessage call in this file
// M-3 fix: type guard instead of unsafe cast
function isReviewPanelMessage(msg: unknown): msg is ReviewPanelMessage {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    'command' in msg &&
    typeof (msg as Record<string, unknown>).command === 'string'
  );
}

// DRY: one escape function for all HTML templates in this module
// M-4 fix: escapes HTML metacharacters for safe insertion into HTML attributes and text
function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

/**
 * Webview panel for reviewing and applying patch artifacts.
 * PATCH-REVIEW-PANEL-1: Creates a webview with file/hunk list and apply/preview actions.
 */
export class PatchReviewPanel {
  private static currentPanel: PatchReviewPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly hunkSelector: HunkSelector;
  private readonly diffView: PatchDiffView;

  private constructor(
    private readonly patch: Patch,
    private readonly context: vscode.ExtensionContext,
    private readonly outputChannel: vscode.OutputChannel
  ) {
    this.hunkSelector = new HunkSelector(patch);
    this.diffView = new PatchDiffView();

    this.panel = vscode.window.createWebviewPanel(
      'ai-collab.patchReview',
      `Review Patch: ${patch.artifactId.slice(0, 8)}`,
      vscode.ViewColumn.One,
      { enableScripts: true, retainContextWhenHidden: true }
    );

    this.panel.webview.html = this.getHtml();

    // M-3 fix: fail-closed type guard instead of unsafe cast
    // BEFORE (M-3 vulnerability):
    //   (msg: unknown) => void this.handleMessage(msg as { command: string; filePath?: string; hunkIndex?: number })
    // AFTER (type guard, fail-closed):
    this.panel.webview.onDidReceiveMessage((msg: unknown) => {
      if (!isReviewPanelMessage(msg)) return;
      void this.handleMessage(msg);
    });

    this.panel.onDidDispose(() => {
      PatchReviewPanel.currentPanel = undefined;
    });
  }

  /**
   * Show the patch review panel. If already open, reveals the existing panel.
   *
   * @param patch - The patch artifact to review
   * @param context - VS Code extension context
   * @param outputChannel - Output channel for logging
   */
  static async show(
    patch: Patch,
    context: vscode.ExtensionContext,
    outputChannel: vscode.OutputChannel
  ): Promise<void> {
    if (PatchReviewPanel.currentPanel) {
      PatchReviewPanel.currentPanel.panel.reveal();
      return;
    }
    PatchReviewPanel.currentPanel = new PatchReviewPanel(patch, context, outputChannel);
  }

  /**
   * Get the current hunk selection state from the selector.
   *
   * @returns Map of filePath → Set<hunkIndex> with selected hunks
   */
  getSelectedHunks(): Map<string, Set<number>> {
    return this.hunkSelector.getSelectedHunks();
  }

  private async handleMessage(message: ReviewPanelMessage): Promise<void> {
    switch (message.command) {
      case 'toggleFile':
        if (message.filePath) {
          this.hunkSelector.toggleFile(message.filePath);
        }
        this.refreshWebview();
        break;

      case 'toggleHunk':
        if (message.filePath !== undefined && message.hunkIndex !== undefined) {
          this.hunkSelector.toggleHunk(message.filePath, message.hunkIndex);
        }
        this.refreshWebview();
        break;

      case 'showDiff': {
        if (message.filePath !== undefined && message.hunkIndex !== undefined) {
          const file = this.patch.targetFiles.find(f => f.path === message.filePath);
          if (file) {
            const hunk = file.hunks[message.hunkIndex];
            if (hunk) {
              await this.diffView.showHunkDiff(file, hunk);
            }
          }
        }
        break;
      }

      case 'applyPatch':
        await vscode.commands.executeCommand(
          'ai-collab.applyPatch',
          this.patch,
          this.hunkSelector.getSelectedHunks()
        );
        break;

      case 'previewPatch':
        await vscode.commands.executeCommand(
          'ai-collab.previewPatch',
          this.patch,
          this.hunkSelector.getSelectedHunks()
        );
        break;
    }
  }

  private refreshWebview(): void {
    this.panel.webview.html = this.getHtml();
  }

  private getHtml(): string {
    const summary = this.hunkSelector.getSummary();
    const filesHtml = this.patch.targetFiles.map(file => this.renderFile(file)).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Patch Review</title>
  <style>
    body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 16px; }
    .summary { margin-bottom: 16px; font-size: 0.9em; color: var(--vscode-descriptionForeground); }
    .file { margin-bottom: 12px; border: 1px solid var(--vscode-widget-border); border-radius: 4px; }
    .file-header { padding: 8px 12px; background: var(--vscode-editor-lineHighlightBackground); cursor: pointer; display: flex; align-items: center; gap: 8px; }
    .hunk { padding: 4px 12px 4px 24px; border-top: 1px solid var(--vscode-widget-border); display: flex; align-items: center; gap: 8px; font-size: 0.85em; }
    .actions { margin-top: 16px; display: flex; gap: 8px; }
    button { padding: 6px 12px; cursor: pointer; border: none; border-radius: 3px; }
    .btn-primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
    .btn-secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
    .btn-small { padding: 2px 8px; font-size: 0.8em; }
  </style>
</head>
<body>
  <h2>Patch Review</h2>
  <div class="summary">${summary.selectedHunks}/${summary.totalHunks} hunks selected across ${summary.selectedFiles}/${summary.totalFiles} files</div>
  <div id="files">${filesHtml}</div>
  <div class="actions">
    <button class="btn-primary" data-action="sendMessage" data-command="applyPatch">Apply Patch</button>
    <button class="btn-secondary" data-action="sendMessage" data-command="previewPatch">Preview</button>
  </div>
  <script>
    const vscode = acquireVsCodeApi();

    // M-4 fix: centralised click/change handler — no inline JS with user-supplied data
    // DRY: one listener for all action buttons and checkboxes; no inline JS path interpolation
    document.addEventListener('click', function(e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'sendMessage') {
        vscode.postMessage({ command: btn.dataset.command });
      } else if (action === 'show-diff') {
        vscode.postMessage({ command: 'showDiff', filePath: btn.dataset.filepath, hunkIndex: parseInt(btn.dataset.hunkindex, 10) });
      }
    });

    document.addEventListener('change', function(e) {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (action === 'toggle-file') {
        vscode.postMessage({ command: 'toggleFile', filePath: el.dataset.filepath });
      } else if (action === 'toggle-hunk') {
        vscode.postMessage({ command: 'toggleHunk', filePath: el.dataset.filepath, hunkIndex: parseInt(el.dataset.hunkindex, 10) });
      }
    });
  </script>
</body>
</html>`;
  }

  private renderFile(file: PatchFile): string {
    const isAccepted = this.hunkSelector.isFileAccepted(file.path);

    // M-4 fix: escapeHtml applied to data-* attribute values; centralized event handler reads them
    // BEFORE (vulnerable): file.path.replace(/'/g, "\\'") used in inline JS strings
    // AFTER (safe): escapeHtml for HTML attribute context; centralized listener handles events
    const safeFilePath = escapeHtml(file.path);

    const hunksHtml = file.hunks.map((hunk, i) => {
      const isSelected = this.hunkSelector.isHunkSelected(file.path, i);
      return `<div class="hunk">
        <input type="checkbox" ${isSelected ? 'checked' : ''}
               data-action="toggle-hunk"
               data-filepath="${safeFilePath}"
               data-hunkindex="${i}">
        <span>Hunk ${i + 1}: lines ${hunk.oldRange.start + 1}–${hunk.oldRange.start + hunk.oldRange.count}</span>
        <button class="btn-small btn-secondary"
                data-action="show-diff"
                data-filepath="${safeFilePath}"
                data-hunkindex="${i}">View Diff</button>
      </div>`;
    }).join('');

    return `<div class="file">
      <div class="file-header">
        <input type="checkbox" ${isAccepted ? 'checked' : ''}
               data-action="toggle-file"
               data-filepath="${safeFilePath}">
        <strong>${escapeHtml(file.path)}</strong> (${file.hunks.length} hunks)
      </div>
      ${hunksHtml}
    </div>`;
  }
}
