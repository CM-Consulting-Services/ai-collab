import * as vscode from 'vscode';
import type { OrchestrationResponse as OrchestrationResponseType, ArtifactSummary as ArtifactSummaryType } from '@ai-collab/protocol';
import { formatUsageSummary } from '../components/usage-display.js';
import { getErrorGuidance, getErrorTitle } from '../components/error-guidance.js';
import { escapeHtml } from './webview-security.js';

/**
 * HTML rendering functions for orchestration views.
 *
 * Separated from view controllers to enable unit testing.
 * NOTE: These functions accept a webview parameter for CSP source,
 * so they are NOT pure functions. They are deterministic given the
 * same inputs but require a webview instance.
 *
 * Boundary: All protocol-derived strings (flowId, artifactId,
 * artifactType, error.message, error.details) MUST be passed
 * through escapeHtml() before interpolation into HTML.
 * Law enforced: Explicit Boundaries (UF-13.3-9).
 */

/**
 * Known artifact type display order.
 * Uses a Map with numeric priority. Unknown artifact types
 * are assigned Infinity so they sort to the end.
 * Law enforced: Explicit Boundaries (UF-13.3-13).
 */
const ARTIFACT_TYPE_PRIORITY: ReadonlyMap<string, number> = new Map([
  ['plan', 1],
  ['critique', 2],
  ['decision', 3],
  ['patch', 4],
]);

/**
 * Sort artifacts by type order (plan, critique, decision, patch).
 * Unknown artifact types are appended at end, not rejected.
 * No exhaustive Record assumption -- new types do not break at compile time.
 */
function sortArtifacts(artifacts: ArtifactSummaryType[]): ArtifactSummaryType[] {
  return [...artifacts].sort((a, b) => {
    const priorityA = ARTIFACT_TYPE_PRIORITY.get(a.artifactType) ?? Infinity;
    const priorityB = ARTIFACT_TYPE_PRIORITY.get(b.artifactType) ?? Infinity;
    return priorityA - priorityB;
  });
}

/**
 * Render completion view HTML.
 *
 * Boundary: escapeHtml enforced on all protocol-derived strings.
 * Law: Explicit Boundaries (UF-13.3-9).
 *
 * @param webview - VS Code webview (for cspSource)
 * @param response - OrchestrationResponseType with status='completed'
 * @param nonce - CSP nonce for inline scripts
 * @returns HTML string
 */
export function renderCompletionHtml(
  webview: vscode.Webview,
  response: OrchestrationResponseType,
  nonce: string
): string {
  const sortedArtifacts = sortArtifacts(response.artifacts);
  // UF-13.3-12: Usage null guard with defaults
  const usage = formatUsageSummary(
    response.usage ?? { totalInputTokens: 0, totalOutputTokens: 0, totalLatencyMs: 0 }
  );
  const cspSource = webview.cspSource;

  const artifactListHtml = sortedArtifacts.map(artifact => `
    <li class="artifact-item" data-artifact-id="${escapeHtml(artifact.artifactId)}">
      <span class="artifact-icon">&#128196;</span>
      <span class="artifact-name">${escapeHtml(artifact.artifactType)}</span>
      <span class="artifact-version">v${artifact.version}</span>
      <button class="artifact-view-btn" data-artifact-id="${escapeHtml(artifact.artifactId)}">View</button>
    </li>
  `).join('');

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${cspSource}; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <title>Orchestration Complete</title>
  <style nonce="${nonce}">
    body {
      padding: 20px;
      color: var(--vscode-foreground);
      background-color: var(--vscode-editor-background);
      font-family: var(--vscode-font-family);
    }

    .completion-container {
      max-width: 800px;
      margin: 0 auto;
    }

    .success-badge {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 16px;
      margin-bottom: 24px;
      background-color: var(--vscode-testing-iconPassed);
      color: var(--vscode-foreground);
      border-radius: 4px;
    }

    .success-icon {
      font-size: 24px;
    }

    .section {
      margin-bottom: 24px;
    }

    .section-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 12px;
      color: var(--vscode-foreground);
    }

    .artifact-list {
      list-style: none;
      padding: 0;
      margin: 0;
    }

    .artifact-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      margin-bottom: 8px;
      background-color: var(--vscode-editor-inactiveSelectionBackground);
      border-radius: 4px;
      cursor: pointer;
    }

    .artifact-item:hover {
      background-color: var(--vscode-list-hoverBackground);
    }

    .artifact-icon {
      font-size: 18px;
    }

    .artifact-name {
      flex: 1;
      font-weight: 500;
      text-transform: capitalize;
    }

    .artifact-version {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }

    .artifact-view-btn {
      padding: 4px 12px;
      background-color: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      border-radius: 2px;
      cursor: pointer;
    }

    .artifact-view-btn:hover {
      background-color: var(--vscode-button-hoverBackground);
    }

    .usage-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
    }

    .usage-item {
      padding: 12px;
      background-color: var(--vscode-editor-background);
      border: 1px solid var(--vscode-input-border);
      border-radius: 4px;
    }

    .usage-label {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      margin-bottom: 4px;
    }

    .usage-value {
      font-size: 20px;
      font-weight: 600;
      color: var(--vscode-foreground);
    }

    .actions {
      display: flex;
      gap: 12px;
      margin-top: 24px;
    }

    .primary-btn, .secondary-btn {
      padding: 8px 16px;
      border: none;
      border-radius: 2px;
      cursor: pointer;
      font-family: var(--vscode-font-family);
    }

    .primary-btn {
      background-color: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }

    .primary-btn:hover {
      background-color: var(--vscode-button-hoverBackground);
    }

    .secondary-btn {
      background-color: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }

    .secondary-btn:hover {
      background-color: var(--vscode-button-secondaryHoverBackground);
    }
  </style>
</head>
<body>
  <div class="completion-container">
    <div class="success-badge">
      <span class="success-icon">✓</span>
      <div>
        <div style="font-weight: 600; font-size: 18px;">Orchestration Complete</div>
        <div style="font-size: 14px; opacity: 0.8;">Flow ID: ${escapeHtml(response.flowId)}</div>
      </div>
    </div>

    <div class="section">
      <h2 class="section-title">Artifacts (${sortedArtifacts.length})</h2>
      <ul class="artifact-list">
        ${artifactListHtml}
      </ul>
    </div>

    <div class="section">
      <h2 class="section-title">Usage Summary</h2>
      <div class="usage-grid">
        <div class="usage-item">
          <div class="usage-label">Total Tokens</div>
          <div class="usage-value">${usage.totalTokens}</div>
        </div>
        <div class="usage-item">
          <div class="usage-label">Duration</div>
          <div class="usage-value">${usage.duration}</div>
        </div>
        <div class="usage-item">
          <div class="usage-label">Input Tokens</div>
          <div class="usage-value">${usage.inputTokens}</div>
        </div>
        <div class="usage-item">
          <div class="usage-label">Output Tokens</div>
          <div class="usage-value">${usage.outputTokens}</div>
        </div>
      </div>
    </div>

    <div class="actions">
      <button class="primary-btn" id="open-session-btn">View Session</button>
      <button class="secondary-btn" id="close-btn">Close</button>
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    // Handle artifact view button clicks
    document.querySelectorAll('.artifact-view-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const artifactId = btn.getAttribute('data-artifact-id');
        vscode.postMessage({ kind: 'navigateToArtifact', artifactId });
      });
    });

    // Handle artifact item clicks
    document.querySelectorAll('.artifact-item').forEach(item => {
      item.addEventListener('click', () => {
        const artifactId = item.getAttribute('data-artifact-id');
        vscode.postMessage({ kind: 'navigateToArtifact', artifactId });
      });
    });

    // Handle action buttons
    document.getElementById('open-session-btn').addEventListener('click', () => {
      vscode.postMessage({ kind: 'openSession' });
    });

    document.getElementById('close-btn').addEventListener('click', () => {
      vscode.postMessage({ kind: 'close' });
    });
  </script>
</body>
</html>
  `;
}

/**
 * Render partial failure view HTML.
 *
 * Boundary: escapeHtml enforced on all protocol-derived strings.
 * Law: Explicit Boundaries (UF-13.3-9).
 *
 * @param webview - VS Code webview (for cspSource)
 * @param response - OrchestrationResponseType with status='partial' or 'failed'
 * @param nonce - CSP nonce for inline scripts
 * @returns HTML string
 */
export function renderPartialHtml(
  webview: vscode.Webview,
  response: OrchestrationResponseType,
  nonce: string
): string {
  const sortedArtifacts = sortArtifacts(response.artifacts);
  // UF-13.3-12: Usage null guard with defaults
  const usage = formatUsageSummary(
    response.usage ?? { totalInputTokens: 0, totalOutputTokens: 0, totalLatencyMs: 0 }
  );
  const cspSource = webview.cspSource;
  // UF-13.3-12: Errors array is optional in OrchestrationResponse schema
  const errors = response.errors ?? [];

  const artifactListHtml = sortedArtifacts.length > 0
    ? sortedArtifacts.map(artifact => `
      <li class="artifact-item" data-artifact-id="${escapeHtml(artifact.artifactId)}">
        <span class="artifact-icon">&#128196;</span>
        <span class="artifact-name">${escapeHtml(artifact.artifactType)}</span>
        <span class="artifact-version">v${artifact.version}</span>
        <button class="artifact-view-btn" data-artifact-id="${escapeHtml(artifact.artifactId)}">View</button>
      </li>
    `).join('')
    : '<li class="no-items">No artifacts created</li>';

  const errorListHtml = errors.map(error => `
    <li class="error-item">
      <div class="error-header">
        <span class="error-icon">&#9888;</span>
        <span class="error-title">${escapeHtml(getErrorTitle(error.errorCode))}</span>
        <span class="error-code">${escapeHtml(error.errorCode)}</span>
      </div>
      <div class="error-message">${escapeHtml(error.message)}</div>
      <div class="error-guidance">${escapeHtml(getErrorGuidance(error.errorCode))}</div>
      ${error.details ? `<div class="error-details">${escapeHtml(JSON.stringify(error.details))}</div>` : ''}
    </li>
  `).join('');

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${cspSource}; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <title>Partial Completion</title>
  <style nonce="${nonce}">
    body {
      padding: 20px;
      color: var(--vscode-foreground);
      background-color: var(--vscode-editor-background);
      font-family: var(--vscode-font-family);
    }

    .partial-container {
      max-width: 800px;
      margin: 0 auto;
    }

    .warning-badge {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 16px;
      margin-bottom: 24px;
      background-color: var(--vscode-inputValidation-warningBackground);
      border-left: 4px solid var(--vscode-inputValidation-warningBorder);
      border-radius: 4px;
    }

    .warning-icon {
      font-size: 24px;
    }

    .section {
      margin-bottom: 24px;
    }

    .section-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 12px;
      color: var(--vscode-foreground);
    }

    .artifact-list, .error-list {
      list-style: none;
      padding: 0;
      margin: 0;
    }

    .artifact-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      margin-bottom: 8px;
      background-color: var(--vscode-editor-inactiveSelectionBackground);
      border-radius: 4px;
      cursor: pointer;
    }

    .artifact-item:hover {
      background-color: var(--vscode-list-hoverBackground);
    }

    .artifact-icon {
      font-size: 18px;
    }

    .artifact-name {
      flex: 1;
      font-weight: 500;
      text-transform: capitalize;
    }

    .artifact-version {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }

    .artifact-view-btn {
      padding: 4px 12px;
      background-color: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      border-radius: 2px;
      cursor: pointer;
    }

    .artifact-view-btn:hover {
      background-color: var(--vscode-button-hoverBackground);
    }

    .error-item {
      padding: 12px;
      margin-bottom: 12px;
      background-color: var(--vscode-inputValidation-errorBackground);
      border-left: 4px solid var(--vscode-inputValidation-errorBorder);
      border-radius: 4px;
    }

    .error-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }

    .error-icon {
      font-size: 18px;
    }

    .error-title {
      font-weight: 600;
      flex: 1;
    }

    .error-code {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      font-family: monospace;
    }

    .error-message {
      margin-bottom: 8px;
      color: var(--vscode-foreground);
    }

    .error-guidance {
      padding: 8px;
      background-color: var(--vscode-editor-background);
      border-radius: 2px;
      font-size: 13px;
      color: var(--vscode-descriptionForeground);
    }

    .error-details {
      margin-top: 8px;
      padding: 8px;
      background-color: var(--vscode-editor-background);
      border-radius: 2px;
      font-size: 12px;
      font-family: monospace;
      color: var(--vscode-descriptionForeground);
      overflow-x: auto;
    }

    .no-items {
      padding: 12px;
      text-align: center;
      color: var(--vscode-descriptionForeground);
    }

    .usage-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
    }

    .usage-item {
      padding: 12px;
      background-color: var(--vscode-editor-background);
      border: 1px solid var(--vscode-input-border);
      border-radius: 4px;
    }

    .usage-label {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      margin-bottom: 4px;
    }

    .usage-value {
      font-size: 20px;
      font-weight: 600;
      color: var(--vscode-foreground);
    }

    .actions {
      display: flex;
      gap: 12px;
      margin-top: 24px;
    }

    .primary-btn, .secondary-btn {
      padding: 8px 16px;
      border: none;
      border-radius: 2px;
      cursor: pointer;
      font-family: var(--vscode-font-family);
    }

    .primary-btn {
      background-color: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }

    .primary-btn:hover {
      background-color: var(--vscode-button-hoverBackground);
    }

    .secondary-btn {
      background-color: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }

    .secondary-btn:hover {
      background-color: var(--vscode-button-secondaryHoverBackground);
    }
  </style>
</head>
<body>
  <div class="partial-container">
    <div class="warning-badge">
      <span class="warning-icon">⚠</span>
      <div>
        <div style="font-weight: 600; font-size: 18px;">${response.status === 'failed' ? 'Orchestration Failed' : 'Partial Completion'}</div>
        <div style="font-size: 14px; opacity: 0.8;">Flow ID: ${escapeHtml(response.flowId)}</div>
      </div>
    </div>

    ${response.artifacts.length > 0 ? `
    <div class="section">
      <h2 class="section-title">Completed Artifacts (${sortedArtifacts.length})</h2>
      <ul class="artifact-list">
        ${artifactListHtml}
      </ul>
    </div>
    ` : ''}

    <div class="section">
      <h2 class="section-title">Errors (${errors.length})</h2>
      <ul class="error-list">
        ${errorListHtml}
      </ul>
    </div>

    <div class="section">
      <h2 class="section-title">Usage Summary</h2>
      <div class="usage-grid">
        <div class="usage-item">
          <div class="usage-label">Total Tokens</div>
          <div class="usage-value">${usage.totalTokens}</div>
        </div>
        <div class="usage-item">
          <div class="usage-label">Duration</div>
          <div class="usage-value">${usage.duration}</div>
        </div>
        <div class="usage-item">
          <div class="usage-label">Input Tokens</div>
          <div class="usage-value">${usage.inputTokens}</div>
        </div>
        <div class="usage-item">
          <div class="usage-label">Output Tokens</div>
          <div class="usage-value">${usage.outputTokens}</div>
        </div>
      </div>
    </div>

    <div class="actions">
      <button class="primary-btn" id="open-session-btn">View Session</button>
      <button class="secondary-btn" id="close-btn">Close</button>
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    // Handle artifact view button clicks
    document.querySelectorAll('.artifact-view-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const artifactId = btn.getAttribute('data-artifact-id');
        vscode.postMessage({ kind: 'navigateToArtifact', artifactId });
      });
    });

    // Handle artifact item clicks (if any artifacts exist)
    document.querySelectorAll('.artifact-item').forEach(item => {
      item.addEventListener('click', () => {
        const artifactId = item.getAttribute('data-artifact-id');
        if (artifactId) {
          vscode.postMessage({ kind: 'navigateToArtifact', artifactId });
        }
      });
    });

    // Handle action buttons
    document.getElementById('open-session-btn').addEventListener('click', () => {
      vscode.postMessage({ kind: 'openSession' });
    });

    document.getElementById('close-btn').addEventListener('click', () => {
      vscode.postMessage({ kind: 'close' });
    });
  </script>
</body>
</html>
  `;
}
