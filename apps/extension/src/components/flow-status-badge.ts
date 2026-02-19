/**
 * WBS 13.4.x: Flow status badge renderer
 * PATCH-002: CSS classes only, no inline styles (CSP compliance)
 */

import type { FlowStatusType } from '@ai-collab/protocol';
import { escapeHtml } from '../views/webview-security.js';

/**
 * Renders a status badge for a flow.
 * Uses CSS classes only - no inline styles (CSP compliance).
 * Badge colors defined in nonce-protected style block.
 *
 * @param status - Flow status enum value
 * @returns HTML string for status badge
 */
export function renderStatusBadge(status: FlowStatusType): string {
  const statusText = escapeHtml(status);
  return `<span class="status-badge status-${statusText}">${statusText}</span>`;
}

/**
 * Returns CSS rules for status badges.
 * Used in nonce-protected style block.
 *
 * @returns CSS string for status badge colors
 */
export function getStatusBadgeCss(): string {
  return `
    .status-badge {
      padding: 2px 8px;
      border-radius: 3px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
    }
    .status-badge.status-completed {
      color: var(--vscode-charts-green);
      background-color: color-mix(in srgb, var(--vscode-charts-green) 20%, transparent);
    }
    .status-badge.status-failed {
      color: var(--vscode-charts-red);
      background-color: color-mix(in srgb, var(--vscode-charts-red) 20%, transparent);
    }
    .status-badge.status-partial {
      color: var(--vscode-charts-yellow);
      background-color: color-mix(in srgb, var(--vscode-charts-yellow) 20%, transparent);
    }
    .status-badge.status-running {
      color: var(--vscode-charts-blue);
      background-color: color-mix(in srgb, var(--vscode-charts-blue) 20%, transparent);
    }
    .status-badge.status-cancelled {
      color: var(--vscode-descriptionForeground);
      background-color: color-mix(in srgb, var(--vscode-descriptionForeground) 20%, transparent);
    }
  `;
}
