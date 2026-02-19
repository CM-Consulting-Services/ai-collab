/**
 * Bucket Detail Component
 *
 * Renders expandable bucket detail sections for progress view.
 * Shows artifact type, latest progress phase, and error details.
 *
 * WBS 13.2.3
 */

import type { BucketStatus, BucketName } from './progress-event-handler';
import { escapeHtml } from './webview-security';

/**
 * Render bucket detail HTML
 *
 * @param bucketName - The bucket name
 * @param bucket - The bucket status
 * @param isActive - Whether this bucket is currently active
 * @param doneObserved - Whether the flow is complete
 * @returns HTML string for bucket detail
 */
export function renderBucketDetail(
  bucketName: BucketName,
  bucket: BucketStatus,
  isActive: boolean,
  doneObserved: boolean
): string {
  const bucketDisplayName = bucketName.charAt(0).toUpperCase() + bucketName.slice(1);

  // Determine bucket icon and status
  let icon = '';
  let statusClass = '';
  let statusText = '';

  if (bucket.artifactObserved) {
    icon = '✓';
    statusClass = 'bucket-completed';
    statusText = 'Artifact Observed';
  } else if (bucket.errorObserved) {
    icon = '✗';
    statusClass = 'bucket-error';
    statusText = 'Error Observed';
  } else if (isActive) {
    icon = '⟳';
    statusClass = 'bucket-active';
    statusText = 'Active';
  } else if (doneObserved) {
    icon = '○';
    statusClass = 'bucket-no-artifact';
    statusText = 'No Artifact Observed';
  } else {
    icon = '○';
    statusClass = 'bucket-pending';
    statusText = 'Pending';
  }

  // Build details array
  const details: string[] = [];

  if (bucket.latestProgressPhase) {
    details.push(`<div><strong>Latest Phase:</strong> ${escapeHtml(bucket.latestProgressPhase)}</div>`);
  }

  if (bucket.latestProgressMessage) {
    details.push(`<div><strong>Message:</strong> ${escapeHtml(bucket.latestProgressMessage)}</div>`);
  }

  if (bucket.artifactObserved && bucket.artifactDetails) {
    details.push(`<div><strong>Artifact ID:</strong> <code>${escapeHtml(bucket.artifactDetails.artifactId)}</code></div>`);
    details.push(`<div><strong>Artifact Type:</strong> ${escapeHtml(bucket.artifactDetails.artifactType)}</div>`);
  }

  if (bucket.errorObserved && bucket.errorDetails) {
    details.push(`<div class="error-detail"><strong>Error Code:</strong> ${escapeHtml(bucket.errorDetails.errorCode)}</div>`);
    details.push(`<div class="error-detail"><strong>Error Message:</strong> ${escapeHtml(bucket.errorDetails.message)}</div>`);
    if (bucket.errorDetails.details) {
      const detailsStr = typeof bucket.errorDetails.details === 'string'
        ? bucket.errorDetails.details
        : JSON.stringify(bucket.errorDetails.details, null, 2);
      details.push(`<div class="error-detail"><strong>Details:</strong> <pre>${escapeHtml(detailsStr)}</pre></div>`);
    }
  }

  const detailsHtml = details.length > 0
    ? `<div class="bucket-details">${details.join('')}</div>`
    : '';

  return `
    <div class="bucket-item ${statusClass}">
      <div class="bucket-header">
        <span class="bucket-icon">${icon}</span>
        <span class="bucket-name">${bucketDisplayName}</span>
        <span class="bucket-status">${statusText}</span>
      </div>
      ${detailsHtml}
    </div>
  `;
}

/**
 * Render all buckets
 *
 * @param buckets - Record of all bucket statuses
 * @param activeBucket - The currently active bucket
 * @param doneObserved - Whether the flow is complete
 * @returns HTML string for all buckets
 */
export function renderAllBuckets(
  buckets: Record<BucketName, BucketStatus>,
  activeBucket: BucketName | undefined,
  doneObserved: boolean
): string {
  const bucketNames: BucketName[] = ['plan', 'critique', 'decision', 'patch', 'unclassified'];

  return bucketNames
    .map(name => renderBucketDetail(
      name,
      buckets[name],
      activeBucket === name,
      doneObserved
    ))
    .join('');
}

/**
 * Get CSS styles for bucket detail component
 *
 * @returns CSS string
 */
export function getBucketDetailStyles(): string {
  return `
    .bucket-item {
      margin-bottom: 12px;
      padding: 12px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
      background: var(--vscode-input-background);
    }

    .bucket-header {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bucket-icon {
      font-size: 16px;
      width: 20px;
      text-align: center;
    }

    .bucket-name {
      font-weight: 600;
      font-size: 14px;
      flex: 1;
    }

    .bucket-status {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }

    .bucket-details {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid var(--vscode-panel-border);
      font-size: 12px;
      line-height: 1.6;
    }

    .bucket-details > div {
      margin-bottom: 6px;
    }

    .bucket-details code {
      font-family: var(--vscode-editor-font-family);
      background: var(--vscode-editor-background);
      padding: 2px 4px;
      border-radius: 2px;
    }

    .bucket-details pre {
      background: var(--vscode-editor-background);
      padding: 8px;
      border-radius: 2px;
      overflow-x: auto;
      margin: 4px 0;
    }

    .bucket-completed {
      border-left: 4px solid var(--vscode-testing-iconPassed);
    }

    .bucket-completed .bucket-icon {
      color: var(--vscode-testing-iconPassed);
    }

    .bucket-error {
      border-left: 4px solid var(--vscode-testing-iconFailed);
    }

    .bucket-error .bucket-icon {
      color: var(--vscode-testing-iconFailed);
    }

    .bucket-active {
      border-left: 4px solid var(--vscode-statusBarItem-prominentBackground);
    }

    .bucket-active .bucket-icon {
      color: var(--vscode-statusBarItem-prominentBackground);
      animation: spin 2s linear infinite;
    }

    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }

    .bucket-no-artifact {
      border-left: 4px solid var(--vscode-disabledForeground);
    }

    .bucket-no-artifact .bucket-status {
      color: var(--vscode-disabledForeground);
    }

    .bucket-pending {
      opacity: 0.6;
    }

    .error-detail {
      color: var(--vscode-errorForeground);
    }
  `;
}
