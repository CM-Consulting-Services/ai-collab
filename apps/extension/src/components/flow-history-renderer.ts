/**
 * WBS 13.4.x: Flow history renderer
 * PATCH-001: Extension host renders HTML, webview only swaps HTML
 * UF-13.4-16: Single rendering path (no duplicate renderer in webview)
 */

import type { OrchestrationFlowSummaryType } from '@ai-collab/protocol';
import { escapeHtml } from '../views/webview-security.js';
import { renderStatusBadge } from './flow-status-badge.js';

/**
 * Renders the flow history section HTML.
 * Pure function - generates complete HTML for all flows.
 * Webview receives this HTML and swaps innerHTML only.
 *
 * @param flows - Array of flow summaries (sorted by UI before calling)
 * @returns HTML string for flow history section
 */
export function renderFlowHistorySection(
  flows: OrchestrationFlowSummaryType[]
): string {
  if (flows.length === 0) {
    return renderEmptyState();
  }

  const flowItems = flows.map(renderFlowItem).join('\n');

  return `
    <div class="flow-history-container">
      <h3 class="flow-history-title">Flow History</h3>
      <div class="flow-history-list">
        ${flowItems}
      </div>
    </div>
  `;
}

/**
 * Renders empty state when no flows exist.
 */
function renderEmptyState(): string {
  return `
    <div class="flow-history-container">
      <h3 class="flow-history-title">Flow History</h3>
      <div class="flow-history-empty">
        <p>No orchestration flows yet.</p>
        <p>Start an orchestration to see flow history here.</p>
      </div>
    </div>
  `;
}

/**
 * Renders a single flow item.
 * No inline styles - uses CSS classes only.
 */
function renderFlowItem(flow: OrchestrationFlowSummaryType): string {
  const flowId = escapeHtml(flow.flowId);
  const problemDesc = flow.problemDescription
    ? escapeHtml(flow.problemDescription)
    : '<em>No description</em>';
  const startTime = formatTimestamp(flow.startTime);
  const endTime = flow.endTime ? formatTimestamp(flow.endTime) : null;
  const duration = flow.endTime
    ? calculateDuration(flow.startTime, flow.endTime)
    : 'In progress';
  const statusBadge = renderStatusBadge(flow.status);
  const artifactCount = flow.artifactCount ?? 0;
  const errorMessage = flow.errorMessage
    ? `<div class="flow-error">${escapeHtml(flow.errorMessage)}</div>`
    : '';

  return `
    <div class="flow-item" data-flow-id="${flowId}">
      <div class="flow-header">
        <div class="flow-status">
          ${statusBadge}
        </div>
        <div class="flow-meta">
          <span class="flow-time">${startTime}</span>
          ${endTime ? ` → <span class="flow-time">${endTime}</span>` : ''}
          <span class="flow-duration">(${duration})</span>
        </div>
      </div>
      <div class="flow-description">
        ${problemDesc}
      </div>
      ${errorMessage}
      <div class="flow-footer">
        <span class="flow-artifacts">${artifactCount} artifact${artifactCount !== 1 ? 's' : ''}</span>
        <button
          class="flow-action-button"
          data-action="rerun"
          data-flow-id="${flowId}"
          ${flow.status === 'running' ? 'disabled' : ''}
        >
          Re-run
        </button>
      </div>
    </div>
  `;
}

/**
 * Formats ISO timestamp to readable format.
 */
function formatTimestamp(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

/**
 * Calculates duration between two ISO timestamps.
 */
function calculateDuration(startIso: string, endIso: string): string {
  try {
    const start = new Date(startIso).getTime();
    const end = new Date(endIso).getTime();
    const durationMs = end - start;

    const seconds = Math.floor(durationMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    }
    if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    }
    return `${seconds}s`;
  } catch {
    return 'Unknown duration';
  }
}

/**
 * Returns CSS rules for flow history.
 * Used in nonce-protected style block.
 */
export function getFlowHistoryCss(): string {
  return `
    .flow-history-container {
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px solid var(--vscode-panel-border);
    }

    .flow-history-title {
      margin: 0 0 16px 0;
      font-size: 14px;
      font-weight: 600;
      color: var(--vscode-foreground);
    }

    .flow-history-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .flow-history-empty {
      padding: 24px;
      text-align: center;
      color: var(--vscode-descriptionForeground);
      font-size: 13px;
    }

    .flow-history-empty p {
      margin: 4px 0;
    }

    .flow-item {
      padding: 12px;
      background-color: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
    }

    .flow-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }

    .flow-meta {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }

    .flow-time {
      color: var(--vscode-descriptionForeground);
    }

    .flow-duration {
      color: var(--vscode-descriptionForeground);
      font-weight: 600;
    }

    .flow-description {
      margin: 8px 0;
      font-size: 13px;
      color: var(--vscode-foreground);
      line-height: 1.4;
    }

    .flow-description em {
      color: var(--vscode-descriptionForeground);
    }

    .flow-error {
      margin: 8px 0;
      padding: 8px;
      background-color: color-mix(in srgb, var(--vscode-errorForeground) 10%, transparent);
      border-left: 2px solid var(--vscode-errorForeground);
      color: var(--vscode-errorForeground);
      font-size: 12px;
    }

    .flow-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--vscode-panel-border);
    }

    .flow-artifacts {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }

    .flow-action-button {
      padding: 4px 12px;
      font-size: 12px;
      color: var(--vscode-button-foreground);
      background-color: var(--vscode-button-background);
      border: none;
      border-radius: 2px;
      cursor: pointer;
    }

    .flow-action-button:hover:not(:disabled) {
      background-color: var(--vscode-button-hoverBackground);
    }

    .flow-action-button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `;
}
