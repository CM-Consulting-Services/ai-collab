/**
 * WBS 13.4.x: External webview script for session detail view
 * PATCH-005: All click handlers and message handling moved from inline scripts
 * PATCH-001: Webview only swaps HTML - NO client-side rendering logic
 */

(function () {
  'use strict';

  // Acquire VS Code API
  const vscode = acquireVsCodeApi();

  /**
   * Initialize page handlers on load
   */
  function initializeHandlers() {
    // Session action buttons
    const closeBtn = document.getElementById('close-session-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        const sessionId = closeBtn.dataset.sessionId || getSessionIdFromPage();
        vscode.postMessage({ type: 'closeSession', sessionId });
      });
    }

    const refreshBtn = document.getElementById('refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        vscode.postMessage({ type: 'refresh' });
      });
    }

    // Artifact card click handlers
    const artifactCards = document.querySelectorAll('.artifact-card');
    artifactCards.forEach(card => {
      card.addEventListener('click', () => {
        const artifactId = card.dataset.artifactId;
        if (artifactId) {
          vscode.postMessage({ type: 'openArtifact', artifactId });
        }
      });
    });
  }

  /**
   * Extracts session ID from page header
   */
  function getSessionIdFromPage() {
    const header = document.querySelector('.session-header h1 code');
    return header ? header.textContent : '';
  }

  /**
   * WBS 13.4.x: Handles flow history re-run button clicks
   * Uses event delegation to handle dynamically loaded flow items
   */
  function initializeFlowHistoryHandlers() {
    const flowContainer = document.getElementById('flow-history-container');
    if (!flowContainer) return;

    // Event delegation: listen on container for button clicks
    flowContainer.addEventListener('click', (event) => {
      const target = event.target;

      // Check if clicked element is a re-run button
      if (target.classList.contains('flow-action-button') && target.dataset.action === 'rerun') {
        const flowId = target.dataset.flowId;
        if (flowId) {
          vscode.postMessage({ type: 'reOrchestrate', flowId });
        }
      }
    });
  }

  /**
   * WBS 13.4.x: Receives messages from extension
   * PATCH-006: Flow history HTML message contract
   */
  window.addEventListener('message', (event) => {
    const message = event.data;

    switch (message.type) {
      case 'flowHistoryData':
        // PATCH-001: Webview only swaps HTML - NO rendering logic
        // Extension host rendered the HTML, we just swap innerHTML
        updateFlowHistory(message.htmlContent);
        break;

      case 'flowHistoryError':
        // Display error in flow history section
        displayFlowHistoryError(message.message);
        break;

      case 'updateSession':
      case 'updateArtifacts':
      case 'error':
        // Future extension messages
        console.log('Received message:', message.type);
        break;

      default:
        console.warn('Unknown message type:', message.type);
    }
  });

  /**
   * Updates flow history section with HTML from extension
   * PATCH-001: Only swaps HTML, no client-side rendering
   */
  function updateFlowHistory(htmlContent) {
    const container = document.getElementById('flow-history-container');
    if (!container) return;

    // Swap innerHTML only - extension host owns rendering
    container.innerHTML = htmlContent;
  }

  /**
   * Displays error message in flow history section
   */
  function displayFlowHistoryError(errorMessage) {
    const container = document.getElementById('flow-history-container');
    if (!container) return;

    container.innerHTML = `
      <div class="flow-history-container">
        <h3 class="flow-history-title">Flow History</h3>
        <div class="flow-history-empty">
          <p style="color: var(--vscode-errorForeground);">Failed to load flow history</p>
          <p>${escapeHtml(errorMessage)}</p>
        </div>
      </div>
    `;
  }

  /**
   * HTML entity escaping (basic - extension host owns primary escaping)
   */
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Initialize on load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initializeHandlers();
      initializeFlowHistoryHandlers();
    });
  } else {
    // Already loaded
    initializeHandlers();
    initializeFlowHistoryHandlers();
  }
})();
