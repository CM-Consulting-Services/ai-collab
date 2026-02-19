import * as vscode from 'vscode';
import type { SessionType, Artifact } from '@ai-collab/protocol';
import { SessionClient } from '../api/session-client';
import { ArtifactClient } from '../api/artifact-client';
import { OrchestrationClient } from '../api/orchestration-client'; // WBS 13.4.x
import type { WebviewMessage } from '../types/webview-messages';
import { validateWebviewMessage } from '../types/webview-messages';
import { generateNonce, getWebviewUri, escapeHtml, generateCsp } from './webview-security';
import { truncateId } from '../utils/string-utils';
import { formatTimestamp } from '../utils/time-utils';
import { getArtifactIcon, getArtifactTypeLabel } from '../utils/artifact-utils';
import { composeTimeline } from './timeline-composer';
import type { TimelineEvent } from './timeline-composer';
import { getSessionStatePresentation, formatUnknownError } from '../shared/session-ui.js';
import { renderFlowHistorySection, getFlowHistoryCss } from '../components/flow-history-renderer'; // WBS 13.4.x
import { getStatusBadgeCss } from '../components/flow-status-badge'; // WBS 13.4.x
import { toRequestDraft } from '../types/orchestration-draft'; // WBS 13.4.x
import type { FilterComponent } from './artifact-filter/index.js'; // WBS 14.4.x

/**
 * Session Detail View controller.
 * Manages WebviewPanel instances for session detail views.
 *
 * Follows WebviewPanel pattern (not WebviewView).
 * Each session gets its own panel, allowing multiple sessions to be viewed simultaneously.
 */
export class SessionDetailView {
  private panels: Map<string, vscode.WebviewPanel> = new Map();

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly sessionClient: SessionClient,
    private readonly artifactClient: ArtifactClient,
    private readonly orchestrationClient: OrchestrationClient, // WBS 13.4.x
    private readonly outputChannel: vscode.OutputChannel,
    private readonly filterComponent?: FilterComponent // WBS 14.4.x — optional for backwards compat
  ) {}

  /**
   * Shows or reveals a session detail webview panel.
   * If panel already exists for the session, it is revealed.
   * Otherwise, a new panel is created.
   *
   * @param sessionId - The ID of the session to display
   */
  public async showWebview(sessionId: string): Promise<void> {
    try {
      // Check if panel already exists for this session
      const existingPanel = this.panels.get(sessionId);
      if (existingPanel) {
        existingPanel.reveal();
        return;
      }

      // Create new webview panel with security settings
      const panel = vscode.window.createWebviewPanel(
        'aiCollabSessionDetail',
        `Session: ${truncateId(sessionId, 8)}`,
        vscode.ViewColumn.One,
        {
          enableScripts: true,
          localResourceRoots: [
            vscode.Uri.joinPath(this.extensionUri, 'src', 'views', 'templates'),
            vscode.Uri.joinPath(this.extensionUri, 'media')
          ],
          retainContextWhenHidden: true
        }
      );

      this.panels.set(sessionId, panel);

      // Fetch and render session data
      await this.refreshPanel(sessionId, panel);

      // Handle webview messages with runtime validation
      panel.webview.onDidReceiveMessage(
        async (data: unknown) => {
          if (!validateWebviewMessage(data)) {
            this.outputChannel.appendLine(
              `[Session Detail] Invalid webview message: ${JSON.stringify(data)}`
            );
            return;
          }
          await this.handleMessage(data, sessionId, panel);
        },
        undefined
      );

      // Clean up on panel dispose
      panel.onDidDispose(
        () => {
          this.panels.delete(sessionId);
          this.outputChannel.appendLine(`[Session Detail] Panel closed for session: ${sessionId}`);
        },
        undefined
      );

      this.outputChannel.appendLine(`[Session Detail] Panel created for session: ${sessionId}`);
    } catch (error: unknown) {
      const errorMessage = formatUnknownError(error);
      this.outputChannel.appendLine(`[Session Detail] Failed to show webview: ${errorMessage}`);
      vscode.window.showErrorMessage(`Failed to open session detail: ${errorMessage}`);
    }
  }

  /**
   * Refreshes a panel with fresh session and artifact data.
   * WBS 13.4.x: Loads flow history asynchronously after panel render
   *
   * @param sessionId - The ID of the session
   * @param panel - The webview panel to refresh
   */
  private async refreshPanel(sessionId: string, panel: vscode.WebviewPanel): Promise<void> {
    try {
      // Fetch session data
      const sessionResult = await this.sessionClient.getSession(sessionId);
      if (!sessionResult.ok) {
        panel.webview.html = this.renderError(
          panel.webview,
          sessionResult.error.message,
          sessionId
        );
        return;
      }

      // Fetch artifacts
      const artifactsResult = await this.artifactClient.listSessionArtifacts(sessionId);
      const allArtifacts = artifactsResult.ok ? artifactsResult.data : [];

      // WBS 14.4.x: Apply type filter if FilterComponent is present
      const artifacts = this.filterComponent
        ? allArtifacts.filter(a => this.filterComponent!.isTypeIncluded(a.artifactType))
        : allArtifacts;

      // Render HTML with security (synchronous - includes placeholder for flow history)
      panel.webview.html = this.renderSessionDetail(
        panel.webview,
        sessionResult.data,
        artifacts
      );

      // WBS 13.4.x: Load flow history asynchronously after panel is created
      // This prevents blocking the UI while fetching flows
      this.loadFlowHistory(sessionId, panel).catch(error => {
        this.outputChannel.appendLine(`[Session Detail] Flow history load failed: ${formatUnknownError(error)}`);
      });
    } catch (error: unknown) {
      const errorMessage = formatUnknownError(error);
      panel.webview.html = this.renderError(panel.webview, errorMessage, sessionId);
    }
  }

  /**
   * Handles messages from webview.
   *
   * @param message - Validated webview message
   * @param sessionId - The session ID associated with the panel
   * @param panel - The webview panel
   */
  private async handleMessage(
    message: WebviewMessage,
    sessionId: string,
    panel: vscode.WebviewPanel
  ): Promise<void> {
    switch (message.type) {
      case 'closeSession':
        await this.handleCloseSession(sessionId, panel);
        break;

      case 'refresh':
        await this.refreshPanel(sessionId, panel);
        break;

      case 'openArtifact':
        await this.handleOpenArtifact(message.artifactId);
        break;

      case 'reOrchestrate': // WBS 13.4.x
        await this.handleReOrchestrate(message.flowId, sessionId);
        break;
    }
  }

  /**
   * Handles close session button click.
   *
   * @param sessionId - The session ID to close
   * @param panel - The webview panel
   */
  private async handleCloseSession(sessionId: string, panel: vscode.WebviewPanel): Promise<void> {
    try {
      const result = await this.sessionClient.closeSession(sessionId);
      if (result.ok) {
        vscode.window.showInformationMessage('Session closed successfully');
        panel.dispose();
        // Note: Tree view refresh would be triggered here once WBS 12.1.1 is implemented
      } else {
        vscode.window.showErrorMessage(`Failed to close session: ${result.error.message}`);
      }
    } catch (error: unknown) {
      const errorMessage = formatUnknownError(error);
      vscode.window.showErrorMessage(`Failed to close session: ${errorMessage}`);
    }
  }

  /**
   * Handles open artifact click.
   * Dispatches as command for WBS 14.x to handle.
   *
   * @param artifactId - The artifact ID to open
   */
  private async handleOpenArtifact(artifactId: string): Promise<void> {
    try {
      // Dispatch as command so WBS 14.x can take ownership
      await vscode.commands.executeCommand('aiCollab.openArtifact', artifactId);
    } catch {
      // Placeholder: Artifact viewer not yet implemented
      vscode.window.showInformationMessage('Artifact viewer not yet implemented');
    }
  }

  /**
   * WBS 13.4.x: Loads flow history and sends HTML to webview.
   * Called asynchronously after panel render to avoid blocking UI.
   *
   * @param sessionId - Session to query flows for
   * @param panel - Webview panel to send message to
   */
  private async loadFlowHistory(sessionId: string, panel: vscode.WebviewPanel): Promise<void> {
    try {
      // Fetch flows from API
      const flowsResult = await this.orchestrationClient.listFlows(sessionId);

      if (!flowsResult.ok) {
        // Send error message to webview
        await panel.webview.postMessage({
          type: 'flowHistoryError',
          message: flowsResult.error.message
        });
        return;
      }

      // Sort flows newest-first (UI owns ordering per UF-13.4-8)
      const sorted = [...flowsResult.data].sort((a, b) => {
        const timeA = new Date(a.startTime).getTime();
        const timeB = new Date(b.startTime).getTime();
        return timeB - timeA; // Descending (newest first)
      });

      // Render HTML in extension host (PATCH-001: single rendering path)
      const html = renderFlowHistorySection(sorted);

      // Send HTML to webview (webview only swaps innerHTML)
      await panel.webview.postMessage({
        type: 'flowHistoryData',
        htmlContent: html
      });

      this.outputChannel.appendLine(`[Session Detail] Flow history loaded: ${sorted.length} flows`);
    } catch (error: unknown) {
      const errorMessage = formatUnknownError(error);
      this.outputChannel.appendLine(`[Session Detail] Flow history error: ${errorMessage}`);

      // Send error to webview
      await panel.webview.postMessage({
        type: 'flowHistoryError',
        message: errorMessage
      });
    }
  }

  /**
   * WBS 13.4.x: Handles re-orchestration request.
   * Fetches flow detail and opens orchestration form with prefilled data.
   *
   * @param flowId - Flow to re-run
   * @param sessionId - Session to re-run in
   */
  private async handleReOrchestrate(flowId: string, sessionId: string): Promise<void> {
    try {
      // Fetch flow detail to get original request
      const flowResult = await this.orchestrationClient.getFlow(flowId);

      if (!flowResult.ok) {
        vscode.window.showErrorMessage(`Failed to load flow: ${flowResult.error.message}`);
        return;
      }

      // Convert to draft (strips idempotencyKey and sessionId)
      const draft = toRequestDraft(flowResult.data.request);

      // Dispatch to orchestration form command (will be implemented in form WBS)
      // For now, show informational message
      this.outputChannel.appendLine(`[Session Detail] Re-orchestrate: flowId=${flowId}, sessionId=${sessionId}`);
      this.outputChannel.appendLine(`[Session Detail] Draft: ${JSON.stringify(draft, null, 2)}`);

      // TODO: When orchestration form is implemented, dispatch:
      // await vscode.commands.executeCommand('aiCollab.startOrchestration', sessionId, draft);

      vscode.window.showInformationMessage(
        `Re-orchestration requested for flow ${flowId.substring(0, 8)}. Form will open when implemented.`
      );
    } catch (error: unknown) {
      const errorMessage = formatUnknownError(error);
      vscode.window.showErrorMessage(`Failed to re-orchestrate: ${errorMessage}`);
    }
  }

  /**
   * Renders the session detail HTML.
   *
   * @param webview - The webview instance
   * @param session - The session data
   * @param artifacts - Array of artifacts
   * @returns HTML string with CSP and escaped data
   */
  private renderSessionDetail(
    webview: vscode.Webview,
    session: SessionType,
    artifacts: Artifact[]
  ): string {
    // Generate security primitives
    const nonce = generateNonce();
    const stylesUri = getWebviewUri(webview, this.extensionUri, [
      'src',
      'views',
      'templates',
      'styles.css'
    ]);
    const cspSource = webview.cspSource;
    const csp = generateCsp(nonce, cspSource);

    // Sort artifacts by createdAt ascending (Behavior Guarantee)
    const sortedArtifacts = [...artifacts].sort((a, b) => {
      const timeA = new Date(a.createdAt).getTime();
      const timeB = new Date(b.createdAt).getTime();
      return timeA - timeB;
    });

    // Cap artifacts at 200 for performance
    const displayArtifacts = sortedArtifacts.length > 200
      ? sortedArtifacts.slice(0, 200)
      : sortedArtifacts;
    const capped = sortedArtifacts.length > 200;

    // Compose timeline
    const timeline = composeTimeline(session, sortedArtifacts);

    // Get state presentation from shared helper
    const statePresentation = getSessionStatePresentation(session.state);

    // WBS 13.4.x: Generate script URI for external webview script
    const scriptUri = getWebviewUri(webview, this.extensionUri, ['media', 'session-detail.js']);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${stylesUri}">
  <title>Session Detail</title>
  <style nonce="${nonce}">
    ${getStatusBadgeCss()}
    ${getFlowHistoryCss()}
  </style>
</head>
<body>
  <div class="session-detail">
    <header class="session-header">
      <h1>Session: <code>${escapeHtml(session.sessionId)}</code></h1>
      <span class="session-state session-state-${escapeHtml(session.state)}" title="${escapeHtml(statePresentation.tooltip)}">${escapeHtml(statePresentation.label)}</span>
    </header>
    <section class="session-metadata">
      <div class="metadata-item">
        <strong>Created:</strong> ${escapeHtml(formatTimestamp(session.createdAt))}
      </div>
      <div class="metadata-item">
        <strong>State:</strong> ${escapeHtml(statePresentation.label)}
      </div>
      ${session.closedAt ? `
      <div class="metadata-item">
        <strong>Closed:</strong> ${escapeHtml(formatTimestamp(session.closedAt))}
      </div>
      ` : ''}
      ${session.metadata ? `
      <details class="metadata-details">
        <summary>Metadata</summary>
        <pre class="metadata-json">${escapeHtml(JSON.stringify(session.metadata, null, 2))}</pre>
      </details>
      ` : ''}
    </section>
    <section class="session-actions">
      ${session.state === 'open' ? '<button id="close-session-btn" class="action-btn">Close Session</button>' : ''}
      <button id="refresh-btn" class="action-btn">Refresh</button>
    </section>
    ${this.renderArtifactList(displayArtifacts, sortedArtifacts.length, capped)}
    ${this.renderTimeline(timeline)}
    <div id="flow-history-container">
      <!-- WBS 13.4.x: Flow history placeholder - loaded async via message -->
      <div class="flow-history-loading">Loading flow history...</div>
    </div>
  </div>
  <script src="${scriptUri}"></script>
</body>
</html>`;
  }

  /**
   * Renders the artifact list section.
   *
   * @param artifacts - Sorted artifacts to display
   * @param totalCount - Total count before capping
   * @param capped - Whether artifacts were capped
   * @returns HTML string
   */
  private renderArtifactList(artifacts: Artifact[], totalCount: number, capped: boolean): string {
    if (artifacts.length === 0) {
      return `
    <section class="artifact-list">
      <h2>Artifacts (0)</h2>
      <div class="empty-state">
        <p>📭 No artifacts yet</p>
      </div>
    </section>`;
    }

    const artifactCards = artifacts.map(artifact => {
      const icon = getArtifactIcon(artifact.artifactType);
      const typeLabel = getArtifactTypeLabel(artifact.artifactType);
      const truncatedId = truncateId(artifact.artifactId, 12);
      const timestamp = formatTimestamp(artifact.createdAt);

      return `
      <div class="artifact-card" data-artifact-id="${escapeHtml(artifact.artifactId)}">
        <div class="artifact-icon">${icon}</div>
        <div class="artifact-info">
          <div class="artifact-type">${escapeHtml(typeLabel)}</div>
          <div class="artifact-id"><code>${escapeHtml(truncatedId)}</code></div>
          <div class="artifact-timestamp">${escapeHtml(timestamp)}</div>
        </div>
      </div>`;
    }).join('');

    return `
    <section class="artifact-list">
      <h2>Artifacts (${totalCount})</h2>
      ${capped ? '<div class="warning">⚠️ Showing first 200 artifacts for performance</div>' : ''}
      <div class="artifact-cards">
        ${artifactCards}
      </div>
    </section>`;
  }

  /**
   * Renders the timeline section.
   *
   * @param events - Timeline events (already sorted)
   * @returns HTML string
   */
  private renderTimeline(events: TimelineEvent[]): string {
    const eventItems = events.map(event => {
      const timestamp = formatTimestamp(event.timestamp);
      return `
      <div class="timeline-event">
        <div class="timeline-icon">${event.icon}</div>
        <div class="timeline-content">
          <div class="timeline-description">${escapeHtml(event.description)}</div>
          <div class="timeline-timestamp">${escapeHtml(timestamp)}</div>
        </div>
      </div>`;
    }).join('');

    return `
    <section class="timeline">
      <h2>Timeline</h2>
      <div class="timeline-track">
        ${eventItems}
      </div>
    </section>`;
  }

  /**
   * Renders an error state.
   *
   * @param webview - The webview instance
   * @param message - Error message
   * @param sessionId - The session ID
   * @returns HTML string
   */
  private renderError(webview: vscode.Webview, message: string, sessionId: string): string {
    const nonce = generateNonce();
    const cspSource = webview.cspSource;
    const csp = generateCsp(nonce, cspSource);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Error</title>
  <style nonce="${nonce}">
    body {
      padding: 20px;
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
    }
    .error {
      background: var(--vscode-inputValidation-errorBackground);
      border: 1px solid var(--vscode-inputValidation-errorBorder);
      padding: 15px;
      border-radius: 4px;
    }
    .error h1 {
      margin-top: 0;
      color: var(--vscode-errorForeground);
    }
    button {
      margin-top: 10px;
      padding: 8px 16px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      cursor: pointer;
      border-radius: 2px;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
  </style>
</head>
<body>
  <div class="error">
    <h1>Failed to Load Session</h1>
    <p>${escapeHtml(message)}</p>
    <button id="retry-btn">Retry</button>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.getElementById('retry-btn').addEventListener('click', () => {
      vscode.postMessage({ type: 'refresh' });
    });
  </script>
</body>
</html>`;
  }
}
