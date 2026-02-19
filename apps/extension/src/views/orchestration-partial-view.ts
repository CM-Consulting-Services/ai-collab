import * as vscode from 'vscode';
import type { OrchestrationResponse as OrchestrationResponseType } from '@ai-collab/protocol';
import { ArtifactNavigator } from '../components/artifact-navigator.js';
import { renderPartialHtml } from './html-renderer.js';
import { generateNonce } from './webview-security.js';

/**
 * Typed webview message union.
 * All messages from webview must match one of these shapes.
 */
type PartialWebviewMessage =
  | { kind: 'navigateToArtifact'; artifactId: string }
  | { kind: 'openSession' }
  | { kind: 'close' };

/**
 * Type guard for webview messages.
 */
function isPartialWebviewMessage(msg: unknown): msg is PartialWebviewMessage {
  if (typeof msg !== 'object' || msg === null) {
    return false;
  }
  const m = msg as Record<string, unknown>;
  return m.kind === 'navigateToArtifact' || m.kind === 'openSession' || m.kind === 'close';
}

/**
 * Orchestration partial failure view.
 *
 * Displays partial or complete failure:
 * - Warning badge
 * - Completed artifacts (if any)
 * - Error list with recovery guidance
 * - Token usage summary
 *
 * Terminal state guard (UF-13.3-10):
 * - isTerminal prevents duplicate done-event handling
 * - Once set, all subsequent state transitions are rejected
 */
export class OrchestrationPartialView {
  private panel: vscode.WebviewPanel | undefined;
  /** UF-13.3-10: Terminal state guard. Once true, no further state transitions. */
  private isTerminal = false;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly artifactNavigator: ArtifactNavigator,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Show partial failure view.
   *
   * UF-13.3-10: Idempotent -- guarded by isTerminal.
   * Only the first call triggers state transition.
   * Subsequent calls are logged and discarded.
   *
   * @param response - OrchestrationResponseType with status='partial' or 'failed'
   */
  async show(response: OrchestrationResponseType): Promise<void> {
    // UF-13.3-10: Terminal state guard
    if (this.isTerminal) {
      this.outputChannel.appendLine(
        `[PartialView] Duplicate show() call ignored (already terminal) for flow: ${response.flowId}`
      );
      return;
    }
    this.isTerminal = true;

    if (response.status !== 'partial' && response.status !== 'failed') {
      throw new Error(`Cannot show partial view for status: ${response.status}`);
    }

    this.outputChannel.appendLine(
      `[PartialView] Showing partial/failed view for flow: ${response.flowId}`
    );

    // Create or reveal webview panel
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.One);
    } else {
      this.panel = vscode.window.createWebviewPanel(
        'orchestrationPartial',
        response.status === 'failed' ? 'Orchestration Failed' : 'Partial Completion',
        vscode.ViewColumn.One,
        {
          enableScripts: true,
          retainContextWhenHidden: true
        }
      );

      this.panel.onDidDispose(
        () => {
          this.panel = undefined;
        },
        undefined,
        this.context.subscriptions
      );
    }

    // Generate CSP nonce
    const nonce = generateNonce();

    // Render partial HTML
    this.panel.webview.html = renderPartialHtml(this.panel.webview, response, nonce);

    // Handle messages from webview
    this.panel.webview.onDidReceiveMessage(
      async (message: unknown) => {
        await this.handleWebviewMessage(message, response);
      },
      undefined,
      this.context.subscriptions
    );
  }

  /**
   * Dispose webview.
   */
  dispose(): void {
    this.panel?.dispose();
  }

  /**
   * Handle messages from webview.
   */
  private async handleWebviewMessage(message: unknown, response: OrchestrationResponseType): Promise<void> {
    if (!isPartialWebviewMessage(message)) {
      this.outputChannel.appendLine(`[PartialView] Invalid message received: ${JSON.stringify(message)}`);
      return;
    }

    switch (message.kind) {
      case 'navigateToArtifact': {
        const artifact = response.artifacts.find(a => a.artifactId === message.artifactId);
        if (artifact) {
          await this.artifactNavigator.navigateToArtifact(artifact);
        }
        break;
      }

      case 'openSession':
        await vscode.commands.executeCommand('aiCollab.showSessionDetail', response.sessionId);
        break;

      case 'close':
        this.panel?.dispose();
        break;
    }
  }
}
