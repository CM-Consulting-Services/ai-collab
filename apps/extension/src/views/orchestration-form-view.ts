import * as vscode from 'vscode';
import * as path from 'path';
import { randomUUID } from 'node:crypto';
import type { OrchestrationRequest } from '@ai-collab/protocol';
import type { OrchestrationService } from '../services/orchestration-service.js';
import type { WorkspaceContextBuilder } from '../services/workspace-context-builder.js';
import type { ConfigManager } from '../config/config-manager.js';
import type { FilesystemPort } from '../services/ports.js';
import type { OrchestrationProgressView } from './orchestration-progress-view.js';
import { ContextPicker } from '../components/context-picker.js';
import { getPresetConfig } from '../utils/preset-mapper.js';
import { redactForLogging } from '../utils/redaction.js';
import { getFileStats } from '../utils/file-stats.js';
import { parseWebviewMessage, type FormData, type PresetName } from '../types/webview-message.js';
import type { ContextFileStat, ContextSummary } from '../types/context-file-stat.js';
import type { ContextBuildMetadata } from '../services/workspace-context-builder.js';

/**
 * Orchestration request form view.
 * Captures orchestration parameters and submits via OrchestrationService.
 *
 * Application layer boundary:
 * - Calls OrchestrationService.startOrchestration(), NOT OrchestrationClient directly
 * - Calls WorkspaceContextBuilder.build(), NOT direct fs/vscode file reads
 * - Uses typed config getters, NOT generic .get<T>() calls
 *
 * Preview Safety:
 * - Preview uses getFileStats() - stats only, NO content reads
 * - Content reads happen ONLY in submit handler via WorkspaceContextBuilder.build()
 * - Test: ORC-CTX-PREVIEW-SAFE-1
 */
export class OrchestrationFormView {
  private panel: vscode.WebviewPanel | undefined;
  private selectedFiles: string[] = [];
  private currentSessionId: string | undefined;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly orchestrationService: OrchestrationService,
    private readonly workspaceContextBuilder: WorkspaceContextBuilder,
    private readonly configManager: ConfigManager,
    private readonly filesystem: FilesystemPort,
    private readonly contextPicker: ContextPicker,
    private readonly progressView: OrchestrationProgressView,
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Show orchestration form for given session.
   */
  async show(sessionId: string): Promise<void> {
    this.currentSessionId = sessionId;

    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.One);
      return;
    }

    this.panel = vscode.window.createWebviewPanel(
      'orchestrationForm',
      'Start Orchestration',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.file(path.join(this.context.extensionPath, 'dist', 'views'))
        ]
      }
    );

    this.panel.webview.html = this.getHtmlContent(this.panel.webview);

    this.panel.webview.onDidReceiveMessage(
      async (message: unknown) => {
        await this.handleWebviewMessage(message);
      },
      undefined,
      this.context.subscriptions
    );

    this.panel.onDidDispose(
      () => {
        this.panel = undefined;
        this.selectedFiles = [];
      },
      undefined,
      this.context.subscriptions
    );

    this.outputChannel.appendLine(`[OrchestrationForm] Opened for session: ${sessionId}`);
  }

  /**
   * Dispose webview.
   */
  dispose(): void {
    this.panel?.dispose();
  }

  /**
   * Handle messages from webview with strict validation.
   * SECURITY: Never log the raw message content -- it may contain user input.
   */
  private async handleWebviewMessage(message: unknown): Promise<void> {
    const parsed = parseWebviewMessage(message);

    if ('error' in parsed) {
      this.outputChannel.appendLine(`[OrchestrationForm] Invalid message rejected: ${parsed.error}`);
      return;
    }

    switch (parsed.command) {
      case 'selectContext':
        await this.handleSelectContext();
        break;

      case 'submit':
        await this.handleSubmit(parsed.data);
        break;

      case 'cancel':
        this.panel?.dispose();
        break;
    }
  }

  /**
   * Handle context file selection.
   */
  private async handleSelectContext(): Promise<void> {
    if (!this.currentSessionId) return;

    const files = await this.contextPicker.selectFiles(this.currentSessionId);
    if (files) {
      this.selectedFiles = files;
      await this.updateContextPreview();
    }
  }

  /**
   * Handle form submission.
   * Builds request -> calls OrchestrationService.startOrchestration() -> handles result.
   */
  private async handleSubmit(data: FormData): Promise<void> {
    if (!this.currentSessionId) {
      vscode.window.showErrorMessage('No active session');
      return;
    }

    // Validate form data
    const validationErrors = this.validateFormData(data);
    if (validationErrors.length > 0) {
      this.panel?.webview.postMessage({
        command: 'validationErrors',
        errors: validationErrors
      });
      return;
    }

    // Generate idempotency key if not provided
    const idempotencyKey = data.idempotencyKey || randomUUID();

    // Get preset configuration (returns ModelRef + ModelConfigOverrides)
    // Config Precedence: Preset overrides ConfigManager defaults
    const presetConfig = getPresetConfig(data.preset);

    // Get workspace folder
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
      vscode.window.showErrorMessage('No workspace folder open');
      return;
    }

    // Build workspace context using WorkspaceContextBuilder service
    // IMPORTANT: This is where file CONTENT is read (not in preview)
    // Pass active editor path (by value, not VS Code API) to preserve DIP boundary.
    // Returns CaptureResult<WorkspaceContextType>
    const activeEditorPath = vscode.window.activeTextEditor?.document.uri.fsPath;
    const captureResult = await this.workspaceContextBuilder.build(
      workspaceFolder.uri.fsPath,
      activeEditorPath
    );

    if (!captureResult.ok) {
      this.outputChannel.appendLine(
        `[OrchestrationForm] Context capture error: ${captureResult.error.message}`
      );
      vscode.window.showWarningMessage(
        `Context capture failed: ${captureResult.error.message}. Submitting without context.`
      );
    }

    // Use captured context (or empty context on failure)
    const workspaceContext = captureResult.ok ? captureResult.data : {};

    // Build orchestration request (protocol-compliant types)
    // Provider assignments: All optional per protocol
    const request: OrchestrationRequest = {
      sessionId: this.currentSessionId,
      problemDescription: data.problemDescription,
      workspaceContext,
      modelConfig: presetConfig.configOverrides,
      providers: {
        plan: presetConfig.modelRef,
        decision: presetConfig.modelRef,
        patch: presetConfig.modelRef,
        // critique: intentionally omitted (backend uses default)
      },
      idempotencyKey
    };

    // Log with redaction (byte sizes only, no content)
    const redacted = redactForLogging(request);
    this.outputChannel.appendLine(
      `[OrchestrationForm] Submitting orchestration: ${JSON.stringify(redacted, null, 2)}`
    );

    // Call OrchestrationService (application layer -- handles SSE internally)
    const result = await this.orchestrationService.startOrchestration(request);

    if (!result.ok) {
      this.outputChannel.appendLine(`[OrchestrationForm] Error: ${result.error.message}`);
      vscode.window.showErrorMessage(`Failed to start orchestration: ${result.error.message}`);

      this.panel?.webview.postMessage({
        command: 'submissionError',
        error: result.error.message
      });
      return;
    }

    // Success
    this.outputChannel.appendLine(`[OrchestrationForm] Orchestration started: ${result.data.flowId}`);
    vscode.window.showInformationMessage(`Orchestration started: ${result.data.flowId}`);

    this.panel?.dispose();

    // WBS 13.2.x: Open progress view
    await this.progressView.showProgress(result.data.flowId, this.currentSessionId, request);
  }

  /**
   * Validate form data.
   */
  private validateFormData(data: FormData): Array<{ field: string; message: string }> {
    const errors: Array<{ field: string; message: string }> = [];

    if (!data.problemDescription || data.problemDescription.trim() === '') {
      errors.push({ field: 'problem-description', message: 'Problem description is required' });
    } else if (data.problemDescription.length > 10000) {
      errors.push({ field: 'problem-description', message: 'Problem description exceeds 10,000 characters' });
    }

    if (data.idempotencyKey) {
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidPattern.test(data.idempotencyKey)) {
        errors.push({ field: 'idempotency-key', message: 'Invalid UUID format' });
      }
    }

    return errors;
  }

  /**
   * Update context preview in webview.
   * SECURITY: Uses file stats only - NO content reads.
   * Content is read ONLY in submit handler.
   * Test: ORC-CTX-PREVIEW-SAFE-1
   */
  private async updateContextPreview(): Promise<void> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) return;

    const maxContextBytes = this.configManager.getMaxContextBytes();

    // Get file stats WITHOUT reading content
    const { fileStats, summary } = await getFileStats(
      this.selectedFiles,
      workspaceFolder.uri.fsPath,
      maxContextBytes,
      this.filesystem
    );

    this.panel?.webview.postMessage({
      command: 'updateContextPreview',
      fileStats,
      summary
    });
  }

  /**
   * Send context size update to webview via the locked updateContextPreview message shape.
   * WBS 15.2.5: Uses locked message shape from context-file-stat.ts.
   */
  private sendContextSizeUpdate(
    metadata: ContextBuildMetadata,
    fileStats: ContextFileStat[]
  ): void {
    const summary: ContextSummary = {
      fileCount: metadata.includedFiles,
      totalBytes: metadata.totalBytes,
      maxContextBytes: metadata.maxContextBytes,
      willTruncate: metadata.truncated
    };
    this.panel?.webview.postMessage({ command: 'updateContextPreview', fileStats, summary });
  }

  /**
   * Get HTML content for webview.
   * Uses external JS file and nonce-based CSP.
   *
   * CSP policy:
   * - default-src 'none' (deny all by default)
   * - style-src ${cspSource} (allow styles from webview URI)
   * - script-src 'nonce-${nonce}' (allow only nonced script tag)
   */
  private getHtmlContent(webview: vscode.Webview): string {
    const cssPath = vscode.Uri.file(
      path.join(this.context.extensionPath, 'dist', 'views', 'orchestration-form.css')
    );
    const scriptPath = vscode.Uri.file(
      path.join(this.context.extensionPath, 'dist', 'views', 'orchestration-form.js')
    );

    const styleUri = webview.asWebviewUri(cssPath);
    const scriptUri = webview.asWebviewUri(scriptPath);
    const cspSource = webview.cspSource;
    const nonce = randomUUID();

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource}; script-src 'nonce-${nonce}';">
  <link rel="stylesheet" href="${styleUri}">
  <title>Start Orchestration</title>
</head>
<body>
  <div class="form-container">
    <h1>Start Orchestration</h1>
    <div class="form-section">
      <label for="problem-description">Problem Description *</label>
      <textarea id="problem-description" rows="8" placeholder="Describe the problem..." required maxlength="10000"></textarea>
      <div class="field-error" id="problem-description-error"></div>
      <div class="field-hint">Required. Max 10,000 characters.</div>
    </div>
    <!-- Context preview section -->
    <div class="form-section">
      <label>Workspace Context</label>
      <button id="select-context-btn" class="secondary-btn">Select Files</button>
      <div id="context-size-display">
        <span id="context-size-summary">Context: Loading...</span>
        <span id="context-size-warning" style="display:none">Warning: Context truncated to fit size limit</span>
      </div>
      <div id="context-preview"></div>
    </div>
    <!-- Preset selector -->
    <div class="form-section">
      <label for="preset-selector">Model Preset</label>
      <select id="preset-selector">
        <option value="conservative">Conservative (temp 0.3)</option>
        <option value="balanced" selected>Balanced (temp 0.7)</option>
        <option value="creative">Creative (temp 0.9)</option>
      </select>
    </div>
    <div class="form-actions">
      <button id="submit-btn" class="primary-btn">Start Orchestration</button>
      <button id="cancel-btn" class="secondary-btn">Cancel</button>
    </div>
  </div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>
    `;
  }
}
