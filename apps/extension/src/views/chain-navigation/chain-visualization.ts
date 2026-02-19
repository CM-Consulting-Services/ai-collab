import type { Artifact } from '@ai-collab/protocol';
import { escapeHtml } from '../webview-security.js';

/**
 * Renders a horizontal causal chain visualization as an HTML fragment.
 * Pure function: no VS Code API dependencies.
 *
 * Each artifact in the chain is rendered as a clickable button with:
 * - `data-artifact-id` — for navigate payload construction
 * - `data-artifact-version` — for navigate payload construction (numeric, not escaped)
 * - `class="chain-node"` — for event delegation in script block
 * - `class="chain-node--current"` — applied only to the currently displayed artifact
 *
 * Click handling: The webview script block in artifact-renderer.ts listens for
 * click events on `.chain-node` elements and posts navigate messages:
 * `{ kind: 'navigate', artifactId, version }` (WBS 14.1.3/14.1.4 contract).
 *
 * XSS prevention: artifactId and artifactType are string fields — escaped with escapeHtml().
 * version is numeric — interpolated directly without escaping.
 *
 * @param chain - Ordered artifacts in the causal chain, earliest to latest
 * @param currentArtifactId - Artifact currently displayed (rendered highlighted)
 * @returns HTML fragment string for insertion into artifact viewer template;
 *          empty string when chain is empty
 */
export function renderChainVisualization(
  chain: Artifact[],
  currentArtifactId: string
): string {
  if (chain.length === 0) return '';

  const nodesHtml = chain.map((artifact, index) => {
    const isCurrent = artifact.artifactId === currentArtifactId;
    const isLast = index === chain.length - 1;
    const typeLabel = escapeHtml(artifact.artifactType);
    const shortId = escapeHtml(artifact.artifactId.slice(0, 8));
    const escapedFullId = escapeHtml(artifact.artifactId);

    const arrowHtml = isLast ? '' : '<span class="chain-arrow" aria-hidden="true">\u2192</span>';

    return `<button type="button"
            class="chain-node${isCurrent ? ' chain-node--current' : ''}"
            data-artifact-id="${escapedFullId}"
            data-artifact-version="${artifact.version}"
            aria-current="${isCurrent ? 'true' : 'false'}"
            aria-label="${typeLabel} ${shortId} v${artifact.version}"><span class="chain-node__type">${typeLabel}</span><span class="chain-node__id">${shortId}</span><span class="chain-node__version">v${artifact.version}</span></button>${arrowHtml}`;
  }).join('');

  return `<nav class="chain-visualization" aria-label="Artifact causal chain">${nodesHtml}</nav>`;
}
