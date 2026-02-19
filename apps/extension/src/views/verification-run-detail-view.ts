/**
 * Verification Run Detail View
 *
 * Webview panel that shows run metadata, per-command outputs (bounded),
 * and explicit truncation metadata badges when outputs are truncated.
 *
 * Law 2: Truncation badge is driven by RunResult.outputs[].truncated (boolean)
 *         from the protocol. NOT inferred from output string length or any
 *         UI heuristic.
 * Law 3: Retry submits a new run request. The view does not locally advance
 *         state. A refresh triggers a new API call.
 * Law 4: Structured error display for deny/timeout/network/retrieval failures.
 *
 * WBS 18.2.x
 */

import * as vscode from 'vscode';
import type { RunResultType, ArtifactRefType } from '@ai-collab/protocol';
import type { VerificationRunClient } from '../api/verification-run-client.js';
import { getRunStateDisplay } from './verification-run-state-model.js';
import { escapeHtml, generateNonce, generateCsp } from './webview-security.js';
import type { CreateDecisionUpdateDeps, RunDecisionUpdateContext } from '../commands/create-decision-update-from-run.js';
import { executeCreateDecisionUpdateFromRun } from '../commands/create-decision-update-from-run.js';

/**
 * Webview panel for displaying verification run detail.
 */
export class VerificationRunDetailView {
  private panel: vscode.WebviewPanel | undefined;

  /**
   * Optional evidence context chain (Law 1: ArtifactRefType[] from protocol).
   * Supplied externally via setEvidenceChain(); not fetched internally (Law 3).
   * WBS 18.3.x
   */
  private evidenceChain: ArtifactRefType[] | undefined;

  /**
   * Optional dependencies for the decision update action.
   * When set, the "Create Decision Update" action in the view is enabled.
   * WBS 19.3.x
   */
  private decisionUpdateDeps: CreateDecisionUpdateDeps | undefined;

  constructor(
    private readonly runClient: VerificationRunClient,
    private readonly extensionUri: vscode.Uri,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Sets the dependencies required for the decision update action.
   * WBS 19.3.x: Caller provides deps; view does not own service clients (Law 3).
   *
   * @param deps - Dependencies for createDecisionUpdateFromRun command
   */
  setDecisionUpdateDeps(deps: CreateDecisionUpdateDeps): void {
    this.decisionUpdateDeps = deps;
  }

  /**
   * Sets the evidence context chain for display in the run detail view.
   * WBS 18.3.x: Chain is pre-resolved by the caller (Law 3 — no API calls here).
   * Law 1: Accepts ArtifactRefType[] from @ai-collab/protocol.
   *
   * @param chain - Ordered artifact refs from the causal chain, or undefined to clear
   */
  setEvidenceChain(chain: ArtifactRefType[] | undefined): void {
    this.evidenceChain = chain;
  }

  /**
   * Opens the detail view for a run result.
   * If the panel is already open, it is reused and its content is replaced.
   *
   * @param run - Run result to display
   */
  show(run: RunResultType): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Two);
    } else {
      this.panel = vscode.window.createWebviewPanel(
        'verificationRunDetail',
        `Run Detail`,
        vscode.ViewColumn.Two,
        {
          // enableScripts: true required for the createDecisionUpdate webview message (WBS 19.3.x)
          enableScripts: true,
          localResourceRoots: [this.extensionUri],
        }
      );

      this.panel.onDidDispose(() => {
        this.panel = undefined;
      });

      // WBS 19.3.x: Register message handler for decision update action (M-1 SRP constraint:
      // this handler MUST live here, NOT in artifact-viewer-base.ts).
      this.panel.webview.onDidReceiveMessage(
        (message: unknown) => this.handleMessage(message),
        undefined,
        []
      );
    }

    this.panel.title = `Run ${run.runId.slice(0, 8)}… — ${getRunStateDisplay(run.state).label}`;
    this.panel.webview.html = this.buildHtml(run);
  }

  /**
   * Handles messages posted from the run detail webview.
   *
   * WBS 19.3.x: Handles 'createDecisionUpdate' message type.
   * M-1 (SRP constraint): This handler is confined to VerificationRunDetailView.
   *                        artifact-viewer-base.ts is NOT modified.
   *
   * @param message - Raw message from webview (must validate before use — Law 2)
   */
  handleMessage(message: unknown): void {
    if (typeof message !== 'object' || message === null) {
      this.outputChannel.appendLine(
        '[VerificationRunDetailView] Ignoring non-object webview message'
      );
      return;
    }

    const msg = message as Record<string, unknown>;

    if (msg['type'] === 'createDecisionUpdate') {
      // Law 2: Validate the context from the webview before forwarding.
      // The webview is an untrusted boundary — never cast directly.
      const context: RunDecisionUpdateContext = {
        runId: typeof msg['runId'] === 'string' ? msg['runId'] : '',
        decisionArtifactId: typeof msg['decisionArtifactId'] === 'string'
          ? msg['decisionArtifactId']
          : '',
      };

      if (!this.decisionUpdateDeps) {
        this.outputChannel.appendLine(
          '[VerificationRunDetailView] createDecisionUpdate message received but ' +
          'decisionUpdateDeps not configured'
        );
        void vscode.window.showErrorMessage(
          'Decision update action is not configured. Please check extension settings.'
        );
        return;
      }

      void executeCreateDecisionUpdateFromRun(context, this.decisionUpdateDeps);
      return;
    }

    this.outputChannel.appendLine(
      `[VerificationRunDetailView] Unhandled message type: ${String(msg['type'])}`
    );
  }

  /**
   * Refreshes the panel with fresh data from the API.
   * Law 3: Issues a new API call — does not advance local state.
   *
   * @param runId - Run ID to refresh
   */
  async refresh(runId: string): Promise<void> {
    const result = await this.runClient.getRun(runId);

    if (!result.ok) {
      this.outputChannel.appendLine(
        `[VerificationRunDetailView] Refresh failed: ${result.error.message}`
      );
      if (this.panel) {
        this.panel.webview.html = this.buildErrorHtml(
          result.error.errorCode,
          result.error.message
        );
      }
      return;
    }

    this.show(result.data);
  }

  /**
   * Disposes the detail panel.
   */
  dispose(): void {
    this.panel?.dispose();
  }

  /**
   * Builds the full HTML document for a run result.
   * All user content is escaped. Truncation badges are driven by
   * RunResult.outputs[].truncated (Law 2).
   * WBS 18.3.x: Includes optional evidence context chain section.
   *
   * @param run - Run result to render
   * @returns HTML string
   */
  private buildHtml(run: RunResultType): string {
    const nonce = generateNonce();
    const stateDisplay = getRunStateDisplay(run.state);
    // WBS 19.3.x: Extend CSP to allow nonce-gated inline script for the decision update button.
    // 'nonce-...' is the approved mechanism for inline scripts under VS Code CSP guidelines.
    const cspSource = this.panel ? this.panel.webview.cspSource : '';
    const csp = cspSource
      ? `default-src 'none'; img-src ${cspSource}; style-src ${cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';`
      : `default-src 'none';`;

    const outputsHtml = run.outputs
      .map(output => renderOutputSection(output))
      .join('\n');

    const errorHtml = run.errorCode
      ? `<div class="error-banner">
           <strong>Error Code:</strong> ${escapeHtml(run.errorCode)}
         </div>`
      : '';

    const completedHtml = run.completedAt
      ? `<div class="meta-item"><span class="meta-label">Completed:</span> <span>${escapeHtml(run.completedAt)}</span></div>`
      : '';

    // WBS 18.3.x: Evidence context chain section (Law 1: ArtifactRefType from protocol)
    // Chain is pre-resolved by caller (Law 3). Commands in outputs are user-controlled —
    // escapeHtml applied in renderOutputSection (CSP/XSS requirement).
    const evidenceChainHtml = this.evidenceChain && this.evidenceChain.length > 0
      ? renderEvidenceChainSection(this.evidenceChain)
      : '';

    // WBS 19.3.x: Decision update action button.
    // Data attributes carry the run and artifact IDs (escaped, never innerHTML'd).
    // The JS handler posts a 'createDecisionUpdate' message to the extension host.
    // CSP: script nonce ensures only this block runs.
    const safeRunId = escapeHtml(run.runId);
    const safeDecisionId = escapeHtml(run.decisionArtifactId);
    const decisionUpdateButtonHtml = `
    <section class="decision-update-section">
      <button
        class="decision-update-btn"
        id="createDecisionUpdateBtn"
        data-run-id="${safeRunId}"
        data-decision-artifact-id="${safeDecisionId}"
        aria-label="Create decision update using this run as evidence">
        Create Decision Update (vN+1)
      </button>
    </section>`;

    // Script posts the 'createDecisionUpdate' message (nonce required by CSP).
    // All data read from data-* attributes — not from user-controlled innerHTML.
    const decisionUpdateScript = `
    <script nonce="${nonce}">
      (function() {
        const vscode = acquireVsCodeApi();
        const btn = document.getElementById('createDecisionUpdateBtn');
        if (btn) {
          btn.addEventListener('click', function() {
            vscode.postMessage({
              type: 'createDecisionUpdate',
              runId: btn.getAttribute('data-run-id'),
              decisionArtifactId: btn.getAttribute('data-decision-artifact-id')
            });
          });
        }
      })();
    </script>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Run Detail</title>
  <style nonce="${nonce}">
    ${getDetailStyles()}
  </style>
</head>
<body>
  <div class="container">
    <header class="run-header">
      <h1>Verification Run</h1>
      <span class="run-state-badge ${escapeHtml(stateDisplay.badgeClass)}">
        ${escapeHtml(stateDisplay.icon)} ${escapeHtml(stateDisplay.label)}
      </span>
    </header>

    <section class="meta-section">
      <div class="meta-item"><span class="meta-label">Run ID:</span> <code>${escapeHtml(run.runId)}</code></div>
      <div class="meta-item"><span class="meta-label">Session:</span> <code>${escapeHtml(run.sessionId)}</code></div>
      <div class="meta-item"><span class="meta-label">Decision:</span> <code>${escapeHtml(run.decisionArtifactId)}</code></div>
      <div class="meta-item"><span class="meta-label">Started:</span> <span>${escapeHtml(run.startedAt)}</span></div>
      ${completedHtml}
    </section>

    ${errorHtml}

    ${evidenceChainHtml}

    ${decisionUpdateButtonHtml}

    <section class="outputs-section">
      <h2>Command Outputs</h2>
      ${outputsHtml}
    </section>
  </div>
  ${decisionUpdateScript}
</body>
</html>`;
  }

  /**
   * Builds an error HTML page for API failures.
   * Law 4: Structured error display — not a generic catch-all.
   *
   * @param errorCode - Protocol error code
   * @param message - Error message from ApiError
   * @returns HTML string
   */
  private buildErrorHtml(errorCode: string, message: string): string {
    const nonce = generateNonce();
    const csp = this.panel
      ? generateCsp(nonce, this.panel.webview.cspSource)
      : `default-src 'none';`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Run Detail — Error</title>
  <style nonce="${nonce}">
    ${getDetailStyles()}
  </style>
</head>
<body>
  <div class="container">
    <header class="run-header">
      <h1>Verification Run</h1>
    </header>
    <div class="retrieval-error">
      <div class="error-code">${escapeHtml(errorCode)}</div>
      <div class="error-message">${escapeHtml(message)}</div>
    </div>
  </div>
</body>
</html>`;
  }
}

/**
 * Renders a single command output section.
 * Truncation badge is driven by output.truncated boolean (Law 2).
 * NOT inferred from output string length or UI heuristic.
 *
 * @param output - Command output from RunResult.outputs[]
 * @returns HTML string for the output section
 */
export function renderOutputSection(
  output: RunResultType['outputs'][number]
): string {
  // Law 2: truncation badge driven ONLY by output.truncated field from protocol
  const truncationBadge = output.truncated
    ? `<span class="truncation-badge">⚠ Truncated</span>`
    : '';

  const exitCodeClass = output.exitCode === 0 ? 'exit-success' : 'exit-failure';
  const stdoutHtml = output.stdout
    ? `<div class="output-block"><span class="output-label">stdout</span><pre>${escapeHtml(output.stdout)}</pre></div>`
    : '';
  const stderrHtml = output.stderr
    ? `<div class="output-block output-stderr"><span class="output-label">stderr</span><pre>${escapeHtml(output.stderr)}</pre></div>`
    : '';

  return `
  <div class="output-section">
    <div class="output-header">
      <code class="command-text">${escapeHtml(output.command)}</code>
      <span class="exit-code ${exitCodeClass}">exit ${escapeHtml(String(output.exitCode))}</span>
      <span class="duration">${escapeHtml(String(output.durationMs))}ms</span>
      ${truncationBadge}
    </div>
    ${stdoutHtml}
    ${stderrHtml}
  </div>`;
}

/**
 * Renders the evidence context chain as a compact HTML section.
 * WBS 18.3.x: Causal chain display within the run detail view.
 *
 * Law 1: Accepts ArtifactRefType[] (from @ai-collab/protocol).
 * CSP/XSS: All values escaped via escapeHtml. data-* for structured data.
 *
 * @param chain - Ordered, pre-resolved artifact ref chain
 * @returns HTML string for the evidence chain section
 */
export function renderEvidenceChainSection(chain: ArtifactRefType[]): string {
  const itemsHtml = chain
    .map((ref, index) => {
      // CSP/XSS: escape all user-controlled strings
      const safeId = escapeHtml(ref.artifactId);
      const safeVersion = escapeHtml(String(ref.version));
      const position = escapeHtml(String(index + 1));

      return `<li class="evidence-chain-item"
          data-artifact-id="${safeId}"
          data-version="${safeVersion}"
          tabindex="0"
          aria-label="Artifact ${position}: ${safeId} version ${safeVersion}">
        <span class="evidence-chain-index" aria-hidden="true">${position}</span>
        <code class="evidence-chain-artifact-id">${safeId}</code>
        <span class="evidence-chain-version">v${safeVersion}</span>
      </li>`;
    })
    .join('\n        ');

  return `
    <section class="evidence-chain-section" aria-label="Evidence causal chain">
      <h2>Evidence Chain</h2>
      <ol class="evidence-chain-list" aria-label="Causal artifact chain">
        ${itemsHtml}
      </ol>
    </section>`;
}

/**
 * Returns CSS styles for the detail view.
 * @returns CSS string
 */
export function getDetailStyles(): string {
  return `
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      margin: 0;
      padding: 0;
    }

    .container {
      max-width: 900px;
      margin: 0 auto;
      padding: 16px;
    }

    .run-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--vscode-panel-border);
    }

    .run-header h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 600;
    }

    .meta-section {
      margin-bottom: 16px;
      padding: 12px;
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
    }

    .meta-item {
      margin-bottom: 6px;
      font-size: 13px;
    }

    .meta-label {
      font-weight: 600;
      margin-right: 6px;
    }

    .error-banner {
      margin-bottom: 16px;
      padding: 12px;
      background: var(--vscode-inputValidation-errorBackground);
      border: 1px solid var(--vscode-inputValidation-errorBorder);
      border-radius: 4px;
      color: var(--vscode-errorForeground);
    }

    .retrieval-error {
      padding: 24px;
      text-align: center;
    }

    .retrieval-error .error-code {
      font-size: 16px;
      font-weight: 600;
      color: var(--vscode-errorForeground);
      margin-bottom: 8px;
    }

    .retrieval-error .error-message {
      font-size: 14px;
      color: var(--vscode-descriptionForeground);
    }

    .outputs-section h2 {
      font-size: 15px;
      font-weight: 600;
      margin-bottom: 12px;
    }

    .output-section {
      margin-bottom: 16px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
      overflow: hidden;
    }

    .output-header {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      background: var(--vscode-input-background);
      border-bottom: 1px solid var(--vscode-panel-border);
      flex-wrap: wrap;
    }

    .command-text {
      font-family: var(--vscode-editor-font-family);
      font-size: 13px;
      flex: 1;
    }

    .exit-code {
      font-size: 12px;
      padding: 2px 6px;
      border-radius: 3px;
    }

    .exit-success {
      background: var(--vscode-testing-iconPassed);
      color: var(--vscode-editor-background);
    }

    .exit-failure {
      background: var(--vscode-testing-iconFailed);
      color: var(--vscode-editor-background);
    }

    .duration {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }

    .truncation-badge {
      font-size: 12px;
      padding: 2px 6px;
      border-radius: 3px;
      background: var(--vscode-editorWarning-background);
      color: var(--vscode-editorWarning-foreground);
      border: 1px solid var(--vscode-editorWarning-border);
      font-weight: 600;
    }

    .output-block {
      padding: 0;
    }

    .output-label {
      display: block;
      font-size: 11px;
      font-weight: 600;
      color: var(--vscode-descriptionForeground);
      padding: 4px 12px 2px;
      background: var(--vscode-editor-background);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .output-block pre {
      margin: 0;
      padding: 8px 12px;
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
      background: var(--vscode-editor-background);
    }

    .output-stderr .output-label {
      color: var(--vscode-errorForeground);
    }

    .output-stderr pre {
      color: var(--vscode-errorForeground);
    }

    /* Run state badge classes */
    .run-state-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 10px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 600;
    }

    .run-state-queued {
      background: var(--vscode-input-background);
      color: var(--vscode-descriptionForeground);
      border: 1px solid var(--vscode-panel-border);
    }

    .run-state-running {
      background: var(--vscode-statusBarItem-prominentBackground);
      color: var(--vscode-statusBarItem-prominentForeground);
    }

    .run-state-success {
      background: var(--vscode-testing-iconPassed);
      color: var(--vscode-editor-background);
    }

    .run-state-failure {
      background: var(--vscode-testing-iconFailed);
      color: var(--vscode-editor-background);
    }

    .run-state-timeout {
      background: var(--vscode-editorWarning-foreground);
      color: var(--vscode-editor-background);
    }

    .run-state-cancelled {
      background: var(--vscode-disabledForeground);
      color: var(--vscode-editor-background);
    }

    /* WBS 18.3.x: Evidence chain section */
    .evidence-chain-section {
      margin-bottom: 16px;
    }

    .evidence-chain-section h2 {
      font-size: 15px;
      font-weight: 600;
      margin-bottom: 8px;
    }

    .evidence-chain-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .evidence-chain-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 12px;
      margin-bottom: 4px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
      background: var(--vscode-input-background);
    }

    /* Keyboard accessibility: visible focus indicator (UF-18.3-3) */
    .evidence-chain-item:focus {
      outline: 2px solid var(--vscode-focusBorder);
      outline-offset: 1px;
    }

    .evidence-chain-index {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
      font-size: 11px;
      font-weight: 600;
      flex-shrink: 0;
    }

    .evidence-chain-artifact-id {
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .evidence-chain-version {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      flex-shrink: 0;
    }

    /* WBS 19.3.x: Decision update action section */
    .decision-update-section {
      margin-bottom: 16px;
    }

    .decision-update-btn {
      padding: 6px 16px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      border-radius: 3px;
      cursor: pointer;
      font-size: 13px;
      font-family: var(--vscode-font-family);
    }

    .decision-update-btn:hover {
      background: var(--vscode-button-hoverBackground);
    }

    .decision-update-btn:focus {
      outline: 2px solid var(--vscode-focusBorder);
      outline-offset: 2px;
    }
  `;
}
