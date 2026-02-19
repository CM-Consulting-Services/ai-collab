import * as vscode from 'vscode';
import type { OrchestrationRequestType, OrchestrationStreamEventType } from '@ai-collab/protocol';
import { OrchestrationClient } from '../api/orchestration-client';
import { generateNonce, escapeHtml, generateCsp } from './webview-security';
import { truncateId } from '../utils/string-utils';
import { formatTimestamp } from '../utils/time-utils';
import { ProgressEventHandler } from './progress-event-handler';
import type { EventHandlerState } from './progress-event-handler';
import { renderAllBuckets, getBucketDetailStyles } from './bucket-detail-component';
import {
  MilestoneDetector,
  ProgressNotificationService,
  createViewProgressAction,
  type IProgressNotificationService,
} from './progress-notifications';

/**
 * Orchestration Progress View controller.
 * Manages WebviewPanel for real-time orchestration progress display.
 *
 * This view owns the AbortController lifecycle and consumption loop.
 * Follows the async generator lifecycle contract defined in WBS 13.2.x:
 * - AbortController created when starting stream
 * - Signal passed to OrchestrationClient
 * - dispose() aborts fetch and cleans up
 * - retry() aborts existing stream before starting new one
 */
export class OrchestrationProgressView {
  private panels: Map<string, vscode.WebviewPanel> = new Map();
  private abortControllers: Map<string, AbortController> = new Map();
  private consumeLoopPromises: Map<string, Promise<void>> = new Map();
  private eventHandlers: Map<string, ProgressEventHandler> = new Map();
  private handlerStates: Map<string, EventHandlerState> = new Map();
  private milestoneDetector: MilestoneDetector = new MilestoneDetector();
  private notificationService: IProgressNotificationService;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly orchestrationClient: OrchestrationClient,
    private readonly outputChannel: vscode.OutputChannel,
    notificationService?: IProgressNotificationService
  ) {
    this.notificationService = notificationService ?? new ProgressNotificationService();
  }

  /**
   * Shows or reveals an orchestration progress webview panel.
   * Starts SSE stream consumption with AbortController-owned lifecycle.
   *
   * @param flowId - The flow ID to display
   * @param sessionId - The session ID
   * @param request - The orchestration request
   */
  public async showProgress(
    flowId: string,
    sessionId: string,
    request: OrchestrationRequestType
  ): Promise<void> {
    try {
      // Check if panel already exists for this flow
      const existingPanel = this.panels.get(flowId);
      if (existingPanel) {
        existingPanel.reveal();
        return;
      }

      // Create new webview panel with security settings
      const panel = vscode.window.createWebviewPanel(
        'aiCollabOrchestrationProgress',
        `Orchestration: ${truncateId(flowId, 8)}`,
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

      this.panels.set(flowId, panel);

      // Create event handler for this flow
      const eventHandler = new ProgressEventHandler();
      this.eventHandlers.set(flowId, eventHandler);
      this.handlerStates.set(flowId, eventHandler.createInitialState());

      // Render initial HTML
      const initialState = this.handlerStates.get(flowId)!;
      const initialHtml = this.renderProgressView(panel.webview, flowId, sessionId, initialState);
      panel.webview.html = initialHtml;

      // Start SSE stream with AbortController
      const abortController = new AbortController();
      this.abortControllers.set(flowId, abortController);

      const consumePromise = this.consumeStream(panel, request, abortController.signal, flowId);
      this.consumeLoopPromises.set(flowId, consumePromise);

      // Handle webview messages
      panel.webview.onDidReceiveMessage(
        async (message: any) => {
          await this.handleMessage(message, flowId, request);
        },
        undefined
      );

      // Clean up on panel dispose
      panel.onDidDispose(
        () => {
          this.dispose(flowId);
        },
        undefined
      );

      this.outputChannel.appendLine(`[Progress View] Panel created for flow: ${flowId}`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.outputChannel.appendLine(`[Progress View] Failed to show progress: ${errorMessage}`);
      vscode.window.showErrorMessage(`Failed to open progress view: ${errorMessage}`);
    }
  }

  /**
   * Consumes SSE stream and updates panel.
   * This is the AbortController-owned consumption loop.
   *
   * @param panel - The webview panel to update
   * @param request - The orchestration request
   * @param signal - AbortSignal for cancellation
   * @param flowId - The flow ID
   */
  private async consumeStream(
    panel: vscode.WebviewPanel,
    request: OrchestrationRequestType,
    signal: AbortSignal,
    flowId: string
  ): Promise<void> {
    try {
      const eventHandler = this.eventHandlers.get(flowId);
      if (!eventHandler) {
        this.outputChannel.appendLine(`[Progress View] No event handler for flow: ${flowId}`);
        return;
      }

      let currentState = this.handlerStates.get(flowId)!;

      for await (const event of this.orchestrationClient.startOrchestrationSSE(request, { signal })) {
        // Check if signal was aborted
        if (signal.aborted) {
          this.outputChannel.appendLine(`[Progress View] Stream aborted for flow: ${flowId}`);
          break;
        }

        // Handle event through event handler
        const result = eventHandler.handleEvent(event, currentState);
        const previousState = currentState;
        currentState = result.state;
        this.handlerStates.set(flowId, currentState);

        // Log warnings
        for (const warning of result.warnings) {
          this.outputChannel.appendLine(`[Progress View] Warning: ${warning}`);
        }

        // Detect and show milestone notifications
        this.detectAndNotifyMilestone(flowId, request.sessionId, previousState, currentState);

        // Update panel UI
        this.updatePanel(panel, flowId, request.sessionId, currentState, event);

        // Check for done event
        if (currentState.doneObserved) {
          this.outputChannel.appendLine(`[Progress View] Flow completed: ${flowId}`);
          break;
        }
      }

      // Stream ended naturally without done event
      if (!signal.aborted && !currentState.doneObserved) {
        this.outputChannel.appendLine(`[Progress View] Stream ended without done event: ${flowId}`);
        currentState = eventHandler.handleStreamError(currentState);
        this.handlerStates.set(flowId, currentState);
        this.updatePanel(panel, flowId, request.sessionId, currentState, null);
      }
    } catch (error: unknown) {
      if (!signal.aborted) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        this.outputChannel.appendLine(`[Progress View] Stream error: ${errorMessage}`);

        const eventHandler = this.eventHandlers.get(flowId);
        if (eventHandler) {
          const currentState = this.handlerStates.get(flowId)!;
          const newState = eventHandler.handleStreamError(currentState);
          this.handlerStates.set(flowId, newState);
          this.updatePanel(panel, flowId, request.sessionId, newState, null);
        }
      }
    }
  }

  /**
   * Updates panel UI with current state and event.
   *
   * @param panel - The webview panel
   * @param flowId - The flow ID
   * @param sessionId - The session ID
   * @param state - Current event handler state
   * @param event - The latest SSE event (if any)
   */
  private updatePanel(
    panel: vscode.WebviewPanel,
    flowId: string,
    sessionId: string,
    state: EventHandlerState,
    event: OrchestrationStreamEventType | null
  ): void {
    // Re-render full HTML with updated state
    const html = this.renderProgressView(panel.webview, flowId, sessionId, state);
    panel.webview.html = html;

    // Also send event to webview for event log
    if (event) {
      panel.webview.postMessage({
        type: 'event',
        event: event
      });
    }
  }


  /**
   * Detects milestone transitions and shows notifications.
   *
   * @param flowId - The flow ID
   * @param sessionId - The session ID
   * @param previousState - Previous event handler state
   * @param currentState - Current event handler state
   */
  private detectAndNotifyMilestone(
    flowId: string,
    sessionId: string,
    previousState: EventHandlerState,
    currentState: EventHandlerState
  ): void {
    // Skip if state hasn't changed
    if (previousState.flowState === currentState.flowState) {
      return;
    }

    // Count artifacts observed
    const artifactCount = Object.values(currentState.buckets).filter(
      bucket => bucket.artifactObserved
    ).length;

    // Get error message if failed
    let errorMessage: string | undefined;
    if (currentState.flowState === 'failed') {
      const errorBucket = Object.values(currentState.buckets).find(
        bucket => bucket.errorObserved && bucket.errorDetails
      );
      errorMessage = errorBucket?.errorDetails?.message;
    }

    // Detect milestone
    const milestone = this.milestoneDetector.detectTransition(
      flowId,
      currentState.flowState,
      sessionId,
      artifactCount,
      errorMessage
    );

    // Show notification if milestone detected
    if (milestone) {
      const panel = this.panels.get(flowId);
      const action = createViewProgressAction(() => {
        panel?.reveal();
      });

      this.notificationService.showMilestone(milestone, [action]);
    }
  }

  /**
   * Handles messages from webview.
   *
   * @param message - The message from webview
   * @param flowId - The flow ID
   * @param request - The original orchestration request
   */
  private async handleMessage(
    message: any,
    flowId: string,
    request: OrchestrationRequestType
  ): Promise<void> {
    if (message.type === 'retry') {
      await this.retry(flowId, request);
    }
  }

  /**
   * Retries orchestration for a flow.
   * Aborts existing stream before starting new one (single-consumer guarantee).
   *
   * @param flowId - The flow ID
   * @param request - The orchestration request
   */
  public async retry(flowId: string, request: OrchestrationRequestType): Promise<void> {
    try {
      const panel = this.panels.get(flowId);
      if (!panel) {
        return;
      }

      this.outputChannel.appendLine(`[Progress View] Retrying flow: ${flowId}`);

      // Abort existing stream
      const abortController = this.abortControllers.get(flowId);
      if (abortController) {
        abortController.abort();
      }

      // Await completion of previous loop
      const consumePromise = this.consumeLoopPromises.get(flowId);
      if (consumePromise) {
        await consumePromise;
      }

      // Reset event handler state
      const eventHandler = this.eventHandlers.get(flowId);
      if (eventHandler) {
        eventHandler.reset();
        this.handlerStates.set(flowId, eventHandler.createInitialState());
      }

      // Start new stream with new controller
      const newAbortController = new AbortController();
      this.abortControllers.set(flowId, newAbortController);

      const newConsumePromise = this.consumeStream(panel, request, newAbortController.signal, flowId);
      this.consumeLoopPromises.set(flowId, newConsumePromise);

      // Reset panel UI
      const initialState = this.handlerStates.get(flowId)!;
      const resetHtml = this.renderProgressView(panel.webview, flowId, request.sessionId, initialState);
      panel.webview.html = resetHtml;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.outputChannel.appendLine(`[Progress View] Retry failed: ${errorMessage}`);
    }
  }

  /**
   * Disposes resources for a flow.
   * Aborts stream consumption and cleans up.
   *
   * @param flowId - The flow ID
   */
  public dispose(flowId: string): void {
    this.outputChannel.appendLine(`[Progress View] Disposing flow: ${flowId}`);

    // Remove panel from map first to prevent infinite loop
    const panel = this.panels.get(flowId);
    this.panels.delete(flowId);

    // Abort stream
    const abortController = this.abortControllers.get(flowId);
    if (abortController) {
      abortController.abort();
      this.abortControllers.delete(flowId);
    }

    // Clean up promises and state
    this.consumeLoopPromises.delete(flowId);
    this.eventHandlers.delete(flowId);
    this.handlerStates.delete(flowId);

    // Clean up milestone detector state
    this.milestoneDetector.clearFlow(flowId);

    // Dispose panel (this will trigger onDidDispose, but flowId is already removed from map)
    if (panel) {
      panel.dispose();
    }
  }

  /**
   * Disposes all resources.
   */
  public disposeAll(): void {
    for (const flowId of this.panels.keys()) {
      this.dispose(flowId);
    }
  }

  /**
   * Renders bucket status HTML using bucket detail component.
   *
   * @param handlerState - The event handler state
   * @returns HTML string for bucket display
   */
  private renderBuckets(handlerState: EventHandlerState): string {
    return `
      <div class="bucket-section">
        <h2 style="font-size: 16px; margin-bottom: 10px;">Pipeline Status</h2>
        ${renderAllBuckets(
          handlerState.buckets,
          handlerState.activeBucket,
          handlerState.doneObserved
        )}
      </div>
    `;
  }

  /**
   * Renders the progress view HTML.
   *
   * @param webview - The webview instance
   * @param flowId - The flow ID
   * @param sessionId - The session ID
   * @param handlerState - The event handler state
   * @returns HTML string with CSP and escaped data
   */
  private renderProgressView(
    webview: vscode.Webview,
    flowId: string,
    sessionId: string,
    handlerState: EventHandlerState
  ): string {
    const state = handlerState.flowState;
    // Generate security primitives
    const nonce = generateNonce();
    const cspSource = webview.cspSource;
    const csp = generateCsp(nonce, cspSource);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Orchestration Progress</title>
  <style nonce="${nonce}">
    body {
      padding: 20px;
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
    }
    .progress-header {
      margin-bottom: 20px;
    }
    .progress-header h1 {
      margin: 0 0 10px 0;
      font-size: 18px;
    }
    .flow-id {
      font-family: var(--vscode-editor-font-family);
      color: var(--vscode-textLink-foreground);
    }
    .state-badge {
      display: inline-block;
      padding: 4px 8px;
      border-radius: 3px;
      font-size: 12px;
      font-weight: 600;
    }
    .state-initializing {
      background: var(--vscode-statusBarItem-warningBackground);
      color: var(--vscode-statusBarItem-warningForeground);
    }
    .state-running {
      background: var(--vscode-statusBarItem-prominentBackground);
      color: var(--vscode-statusBarItem-prominentForeground);
    }
    .state-completed {
      background: var(--vscode-testing-iconPassed);
      color: var(--vscode-button-foreground);
    }
    .state-failed {
      background: var(--vscode-testing-iconFailed);
      color: var(--vscode-button-foreground);
    }
    .state-disconnected {
      background: var(--vscode-statusBarItem-errorBackground);
      color: var(--vscode-statusBarItem-errorForeground);
    }
    .progress-content {
      margin-top: 20px;
    }
    .retry-button {
      margin-top: 10px;
      padding: 8px 16px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      cursor: pointer;
      border-radius: 2px;
    }
    .retry-button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    #event-log {
      margin-top: 20px;
      padding: 10px;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 3px;
      max-height: 400px;
      overflow-y: auto;
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
    }
    .event-item {
      margin-bottom: 5px;
      padding: 5px;
      border-left: 3px solid var(--vscode-textLink-foreground);
      background: var(--vscode-input-background);
    }
    .bucket-section {
      margin-top: 20px;
    }
    ${getBucketDetailStyles()}
  </style>
</head>
<body>
  <div class="progress-header">
    <h1>Orchestration Progress</h1>
    <div>Flow ID: <code class="flow-id">${escapeHtml(flowId)}</code></div>
    ${sessionId ? `<div>Session ID: <code class="flow-id">${escapeHtml(sessionId)}</code></div>` : ''}
    <div style="margin-top: 10px;">
      <span class="state-badge state-${escapeHtml(state)}">${escapeHtml(state.toUpperCase())}</span>
      <span style="margin-left: 10px; font-size: 12px;">Events: ${handlerState.eventsProcessed}</span>
    </div>
  </div>
  <div class="progress-content">
    ${state === 'disconnected' ? '<button class="retry-button" id="retry-btn">Retry</button>' : ''}
    ${this.renderBuckets(handlerState)}
    <div id="event-log"></div>
  </div>
  <script nonce="${nonce}">
    (function() {
      const vscode = acquireVsCodeApi();
      const eventLog = document.getElementById('event-log');

      // Handle retry button
      const retryBtn = document.getElementById('retry-btn');
      if (retryBtn) {
        retryBtn.addEventListener('click', () => {
          vscode.postMessage({ type: 'retry' });
        });
      }

      // Listen for events from extension
      window.addEventListener('message', event => {
        const message = event.data;
        if (message.type === 'event') {
          const eventItem = document.createElement('div');
          eventItem.className = 'event-item';
          eventItem.textContent = JSON.stringify(message.event, null, 2);
          eventLog.appendChild(eventItem);
          eventLog.scrollTop = eventLog.scrollHeight;
        }
      });
    })();
  </script>
</body>
</html>`;
  }
}
