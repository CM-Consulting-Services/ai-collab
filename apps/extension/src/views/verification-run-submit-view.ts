import * as vscode from 'vscode';
import type { VerificationRunRequestType, RunResultType } from '@ai-collab/protocol';
import { VerificationRunRequest, RunResult } from '@ai-collab/protocol';
import { HttpClient } from '../api/http-client.js';
import { parseWebviewMessage } from '../types/webview-message.js';
import { getUserMessage } from '../errors/error-messages.js';
import { generateNonce, generateCsp } from './webview-security.js';

// TODO (WBS 18.2.x): Replace direct HttpClient usage with dedicated VerificationRunClient
// once it is introduced in that WBS.

/**
 * Submission state machine.
 * idle → submitting → submitted | error
 * Law 4: States are explicit and deterministic.
 */
export type SubmitState = 'idle' | 'submitting' | 'submitted' | 'error';

/**
 * Verification Run Submit View.
 * Presents a submission panel for triggering a verification run against a
 * decision artifact. Implements the state machine:
 *   idle → submitting → submitted | error
 *
 * Law 2: All inbound webview messages are validated via parseWebviewMessage
 *         before any protocol request is constructed.
 * Law 3: UI validates form completeness only. Service owns policy/allowlist.
 * Law 4: Submit button disabled during submitting; structured error displayed
 *         via getUserMessage on failure.
 */
export class VerificationRunSubmitView {
  private panel: vscode.WebviewPanel | undefined;
  private state: SubmitState = 'idle';
  private errorMessage: string | undefined;
  private runResult: RunResultType | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly http: HttpClient,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Shows the submission panel for the given session and decision artifact.
   * @param sessionId - The owning session (injected by extension host, not webview).
   * @param decisionArtifactId - Pre-selected decision artifact ID.
   * @param decisionVersion - Pre-selected decision artifact version.
   */
  public async show(
    sessionId: string,
    decisionArtifactId: string,
    decisionVersion: number
  ): Promise<void> {
    if (this.panel) {
      this.panel.reveal();
      return;
    }

    this.state = 'idle';
    this.errorMessage = undefined;
    this.runResult = undefined;

    this.panel = vscode.window.createWebviewPanel(
      'aiCollabVerificationRunSubmit',
      'Submit Verification Run',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: false,
      }
    );

    this.panel.webview.html = this.renderHtml(
      this.panel.webview,
      sessionId,
      decisionArtifactId,
      decisionVersion
    );

    this.panel.webview.onDidReceiveMessage(async (raw: unknown) => {
      await this.handleMessage(raw, sessionId, decisionArtifactId, decisionVersion);
    });

    this.panel.onDidDispose(() => {
      this.panel = undefined;
      this.state = 'idle';
    });
  }

  /**
   * Handles inbound messages from the webview.
   * Law 2: Validates via parseWebviewMessage before constructing protocol request.
   */
  private async handleMessage(
    raw: unknown,
    sessionId: string,
    decisionArtifactId: string,
    decisionVersion: number
  ): Promise<void> {
    const parsed = parseWebviewMessage(raw);

    if ('error' in parsed) {
      this.outputChannel.appendLine(
        `[VerificationRunSubmitView] Invalid message: ${parsed.error}`
      );
      return;
    }

    if (parsed.command !== 'submitVerificationRun') {
      // Other commands (cancel, etc.) handled here
      if (parsed.command === 'cancel') {
        this.panel?.dispose();
      }
      return;
    }

    // Transition: idle → submitting
    this.state = 'submitting';
    this.errorMessage = undefined;
    this.updatePanel(sessionId, decisionArtifactId, decisionVersion);

    // Construct full protocol request — Law 1: use VerificationRunRequest type
    const requestPayload: VerificationRunRequestType = {
      sessionId,
      decisionArtifactId: parsed.data.decisionArtifactId,
      decisionVersion: parsed.data.decisionVersion,
      commands: parsed.data.commands,
      ...(parsed.data.timeoutMs !== undefined ? { timeoutMs: parsed.data.timeoutMs } : {}),
    };

    // Validate the full request against protocol schema before sending
    const validation = VerificationRunRequest.safeParse(requestPayload);
    if (!validation.success) {
      this.state = 'error';
      this.errorMessage = getUserMessage('VALIDATION_ERROR', {
        operation: 'Submit Verification Run',
      });
      this.outputChannel.appendLine(
        `[VerificationRunSubmitView] Protocol validation failed: ${validation.error.message}`
      );
      this.updatePanel(sessionId, decisionArtifactId, decisionVersion);
      return;
    }

    // Submit to service
    // TODO (WBS 18.2.x): Replace with VerificationRunClient.submitRun() once available.
    const result = await this.http.post(
      '/runs',
      validation.data,
      RunResult
    );

    if (!result.ok) {
      // Transition: submitting → error
      this.state = 'error';
      this.errorMessage = getUserMessage(result.error.errorCode, {
        operation: 'Submit Verification Run',
      });
      this.outputChannel.appendLine(
        `[VerificationRunSubmitView] Submission failed: ${result.error.message}`
      );
    } else {
      // Transition: submitting → submitted
      this.state = 'submitted';
      this.runResult = result.data;
      this.outputChannel.appendLine(
        `[VerificationRunSubmitView] Run submitted: ${result.data.runId}`
      );
    }

    this.updatePanel(sessionId, decisionArtifactId, decisionVersion);
  }

  /**
   * Re-renders the panel HTML with current state.
   */
  private updatePanel(
    sessionId: string,
    decisionArtifactId: string,
    decisionVersion: number
  ): void {
    if (!this.panel) return;
    this.panel.webview.html = this.renderHtml(
      this.panel.webview,
      sessionId,
      decisionArtifactId,
      decisionVersion
    );
  }

  /**
   * Renders the submission form HTML.
   * Reflects the current state machine state.
   */
  public renderHtml(
    webview: vscode.Webview,
    sessionId: string,
    decisionArtifactId: string,
    decisionVersion: number
  ): string {
    const nonce = generateNonce();
    const csp = generateCsp(nonce, webview.cspSource);

    const isSubmitting = this.state === 'submitting';
    const isSubmitted = this.state === 'submitted';
    const isError = this.state === 'error';

    const submitDisabled = isSubmitting || isSubmitted ? 'disabled' : '';
    const spinnerHtml = isSubmitting
      ? '<span class="spinner" aria-label="Submitting...">&#9696;</span>'
      : '';

    const statusHtml = isError
      ? `<div class="error-banner" role="alert">${escapeHtml(this.errorMessage ?? 'An unexpected error occurred.')}</div>`
      : isSubmitted
      ? `<div class="success-banner" role="status">Run submitted successfully. Run ID: ${escapeHtml(this.runResult?.runId ?? '')}</div>`
      : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Submit Verification Run</title>
  <style>
    body { font-family: var(--vscode-font-family); padding: 16px; color: var(--vscode-foreground); background: var(--vscode-editor-background); }
    label { display: block; margin-top: 12px; font-weight: bold; }
    input, textarea { width: 100%; box-sizing: border-box; margin-top: 4px; padding: 6px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border); border-radius: 2px; }
    textarea { height: 80px; resize: vertical; font-family: var(--vscode-editor-font-family); }
    button { margin-top: 16px; padding: 8px 16px; background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; cursor: pointer; border-radius: 2px; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .error-banner { margin-top: 12px; padding: 8px 12px; background: var(--vscode-inputValidation-errorBackground); border: 1px solid var(--vscode-inputValidation-errorBorder); color: var(--vscode-inputValidation-errorForeground); border-radius: 2px; }
    .success-banner { margin-top: 12px; padding: 8px 12px; background: var(--vscode-inputValidation-infoBackground); border: 1px solid var(--vscode-inputValidation-infoBorder); color: var(--vscode-inputValidation-infoForeground); border-radius: 2px; }
    .readonly-field { padding: 6px; background: var(--vscode-input-background); color: var(--vscode-descriptionForeground); border: 1px solid var(--vscode-input-border); border-radius: 2px; font-size: 0.9em; word-break: break-all; }
    .hint { font-size: 0.85em; color: var(--vscode-descriptionForeground); margin-top: 2px; }
    .spinner { margin-left: 8px; }
  </style>
</head>
<body>
  <h2>Submit Verification Run</h2>

  ${statusHtml}

  <form id="run-form">
    <label>Session ID</label>
    <div class="readonly-field">${escapeHtml(sessionId)}</div>

    <label>Decision Artifact ID</label>
    <div class="readonly-field">${escapeHtml(decisionArtifactId)}</div>

    <label>Decision Version</label>
    <div class="readonly-field">${escapeHtml(String(decisionVersion))}</div>

    <label for="commands">Commands (one per line, 1–10 required)</label>
    <textarea id="commands" name="commands" placeholder="npm test&#10;npm run lint" ${submitDisabled}></textarea>
    <p class="hint">Enter each command on a separate line. The service validates each command against its allowlist policy.</p>

    <label for="timeoutMs">Timeout (ms, optional, 1000–300000)</label>
    <input type="number" id="timeoutMs" name="timeoutMs" min="1000" max="300000" placeholder="Leave blank for service default" ${submitDisabled}>

    <div>
      <button type="submit" id="submit-btn" ${submitDisabled}>
        Submit Run ${spinnerHtml}
      </button>
      <button type="button" id="cancel-btn">Cancel</button>
    </div>
  </form>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    document.getElementById('run-form').addEventListener('submit', (e) => {
      e.preventDefault();

      const commandsRaw = document.getElementById('commands').value.trim();
      const commandLines = commandsRaw.split('\\n').map(c => c.trim()).filter(c => c.length > 0);

      if (commandLines.length < 1 || commandLines.length > 10) {
        return; // UI-level completeness check only
      }

      const timeoutRaw = document.getElementById('timeoutMs').value.trim();
      const timeoutMs = timeoutRaw ? parseInt(timeoutRaw, 10) : undefined;

      vscode.postMessage({
        command: 'submitVerificationRun',
        data: {
          decisionArtifactId: ${JSON.stringify(decisionArtifactId)},
          decisionVersion: ${decisionVersion},
          commands: commandLines,
          ...(timeoutMs !== undefined ? { timeoutMs } : {})
        }
      });
    });

    document.getElementById('cancel-btn').addEventListener('click', () => {
      vscode.postMessage({ command: 'cancel' });
    });
  </script>
</body>
</html>`;
  }

  /**
   * Disposes the panel and resets state.
   */
  public dispose(): void {
    this.panel?.dispose();
    this.panel = undefined;
    this.state = 'idle';
    this.errorMessage = undefined;
    this.runResult = undefined;
  }
}

/**
 * Escapes HTML special characters for safe rendering.
 * Inline helper to avoid circular dependency with webview-security.ts.
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
