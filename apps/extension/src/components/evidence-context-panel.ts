/**
 * Evidence Context Panel
 *
 * Renders a compact causal context panel showing the ordered artifact chain
 * associated with a verification run. Accepts a pre-resolved, ordered list
 * of ArtifactRefType values — NOT a live ChainNavigator reference.
 *
 * Law 1: Uses ArtifactRefType from @ai-collab/protocol.
 * Law 4: Renders structured error state for missing artifacts — no raw throws.
 * CSP/XSS: All user-controlled content must be escaped via escapeHtml before
 *          insertion into webview HTML. data-* attributes for structured data.
 *
 * WBS 18.3.x
 */

import * as vscode from 'vscode';
import type { ArtifactRefType } from '@ai-collab/protocol';
import { escapeHtml, generateNonce, generateCsp } from '../views/webview-security.js';
import { getUserMessage } from '../errors/error-messages.js';

/**
 * Ordered artifact chain entry for display.
 */
export interface ChainEntry {
  artifactId: string;
  version: number;
  /** Optional label for the artifact type, derived from caller context */
  label?: string;
}

/**
 * Evidence context panel for displaying causal artifact chains.
 *
 * Factory: EvidenceContextPanel.create(context, chain)
 * The chain is a pre-resolved, ordered list of ArtifactRefType values.
 * The panel is independently testable with fixed data.
 */
export class EvidenceContextPanel {
  private panel: vscode.WebviewPanel | undefined;

  private constructor(
    private readonly extensionContext: vscode.ExtensionContext,
    private readonly chain: ArtifactRefType[]
  ) {}

  /**
   * Factory method. Creates and shows the evidence context panel.
   *
   * @param context - VS Code extension context
   * @param chain - Pre-resolved, ordered artifact ref chain (Law 1: ArtifactRefType[])
   * @returns Panel instance
   */
  static create(
    context: vscode.ExtensionContext,
    chain: ArtifactRefType[]
  ): EvidenceContextPanel {
    const instance = new EvidenceContextPanel(context, chain);
    instance.show();
    return instance;
  }

  /**
   * Opens or reveals the panel.
   */
  show(): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Three);
      return;
    }

    this.panel = vscode.window.createWebviewPanel(
      'evidenceContextPanel',
      'Evidence Context',
      vscode.ViewColumn.Three,
      {
        enableScripts: false,
        localResourceRoots: [this.extensionContext.extensionUri],
      }
    );

    this.panel.onDidDispose(() => {
      this.panel = undefined;
    });

    this.panel.webview.html = this.buildHtml(this.chain);
  }

  /**
   * Disposes the panel.
   */
  dispose(): void {
    this.panel?.dispose();
  }

  /**
   * Builds the panel HTML.
   * Law 4: If chain is empty, renders a structured NOT_FOUND error state.
   * CSP/XSS: All content is escaped via escapeHtml. data-* attrs for structured data.
   *
   * @param chain - Ordered artifact ref chain
   * @returns HTML string
   */
  buildHtml(chain: ArtifactRefType[]): string {
    const nonce = generateNonce();
    const csp = this.panel
      ? generateCsp(nonce, this.panel.webview.cspSource)
      : `default-src 'none'; style-src 'nonce-${nonce}';`;

    if (chain.length === 0) {
      // Law 4: Structured error state — not an uncaught exception.
      const notFoundMessage = getUserMessage('NOT_FOUND', {
        operation: 'Load Evidence Context',
      });

      return buildPanelDocument(nonce, csp, `
  <div class="error-state" role="alert" aria-live="assertive">
    <div class="error-code">NOT_FOUND</div>
    <div class="error-message">${escapeHtml(notFoundMessage)}</div>
  </div>`);
    }

    const chainHtml = buildChainHtml(chain);

    return buildPanelDocument(nonce, csp, `
  <section class="chain-section" aria-label="Causal artifact chain">
    <h2 id="chain-heading">Evidence Chain</h2>
    <ol class="chain-list" aria-labelledby="chain-heading">
      ${chainHtml}
    </ol>
  </section>`);
  }
}

/**
 * Renders the ordered artifact chain as HTML list items.
 * CSP/XSS: artifactId and version are escaped.
 * data-artifact-id and data-version carry structured data for potential scripting.
 *
 * @param chain - Ordered artifact refs
 * @returns HTML string for list items
 */
export function buildChainHtml(chain: ArtifactRefType[]): string {
  return chain
    .map((ref, index) => {
      // Escape all user-controlled strings before HTML insertion
      const safeId = escapeHtml(ref.artifactId);
      const safeVersion = escapeHtml(String(ref.version));
      const position = index + 1;

      return `<li class="chain-item"
          data-artifact-id="${safeId}"
          data-version="${safeVersion}"
          tabindex="0"
          aria-label="Artifact ${position}: ${safeId} version ${safeVersion}">
        <span class="chain-index" aria-hidden="true">${escapeHtml(String(position))}</span>
        <span class="chain-artifact-id">${safeId}</span>
        <span class="chain-version">v${safeVersion}</span>
      </li>`;
    })
    .join('\n      ');
}

/**
 * Wraps content in a full HTML document with CSP and styles.
 *
 * @param nonce - Cryptographic nonce for inline styles
 * @param csp - Content Security Policy header value
 * @param bodyContent - HTML body content (caller-escaped)
 * @returns Full HTML document string
 */
function buildPanelDocument(nonce: string, csp: string, bodyContent: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Evidence Context</title>
  <style nonce="${nonce}">
    ${getPanelStyles()}
  </style>
</head>
<body>
  <div class="container">
    <header class="panel-header">
      <h1>Evidence Context</h1>
    </header>
${bodyContent}
  </div>
</body>
</html>`;
}

/**
 * Returns CSS styles for the evidence context panel.
 * Includes keyboard focus styles for accessibility (UF-18.3-3).
 *
 * @returns CSS string
 */
export function getPanelStyles(): string {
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
      max-width: 700px;
      margin: 0 auto;
      padding: 16px;
    }

    .panel-header {
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--vscode-panel-border);
    }

    .panel-header h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }

    .chain-section h2 {
      font-size: 14px;
      font-weight: 600;
      margin-bottom: 8px;
      color: var(--vscode-descriptionForeground);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .chain-list {
      list-style: none;
      margin: 0;
      padding: 0;
      counter-reset: chain-counter;
    }

    .chain-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      margin-bottom: 4px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
      background: var(--vscode-input-background);
      cursor: default;
    }

    /* Keyboard accessibility: visible focus indicator (UF-18.3-3) */
    .chain-item:focus {
      outline: 2px solid var(--vscode-focusBorder);
      outline-offset: 1px;
    }

    .chain-index {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
      font-size: 11px;
      font-weight: 600;
      flex-shrink: 0;
    }

    .chain-artifact-id {
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .chain-version {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      flex-shrink: 0;
    }

    .error-state {
      padding: 24px;
      text-align: center;
    }

    .error-state .error-code {
      font-size: 16px;
      font-weight: 600;
      color: var(--vscode-errorForeground);
      margin-bottom: 8px;
    }

    .error-state .error-message {
      font-size: 14px;
      color: var(--vscode-descriptionForeground);
    }
  `;
}
