import type {
  Artifact,
  PlanArtifactType,
  CritiqueArtifactType,
  DecisionArtifactType,
  PatchArtifactType,
  ArtifactRefType
} from '@ai-collab/protocol';
import { escapeHtml, generateCsp } from './webview-security.js';
import { renderChainVisualization } from './chain-navigation/chain-visualization.js';

/**
 * A single version option for the version navigation dropdown.
 * WBS 14.1.4: Merged cross-WBS renderer context.
 */
export interface VersionOption {
  version: number;
  supersedesVersion?: number;
}

/**
 * Render context passed to renderArtifactHtml.
 * WBS 14.1.4: Merged contract from 14.1.3 (knownRefs) and 14.1.4 (versionOptions).
 * WBS 14.3.x: Added chain and currentArtifactId for causal chain visualization.
 */
export interface RenderContext {
  /** All known versions of this artifact, sorted ascending. Must contain at least current. */
  versionOptions: VersionOption[];
  /** Set of known artifact ref keys in "artifactId@version" format. undefined = unverified. */
  knownRefs?: Set<string>;
  /** True when listSessionArtifacts failed — version list is degraded to single entry. */
  versionListUnverified?: boolean;
  /**
   * WBS 14.3.x: Ordered artifacts in the causal chain for visualization.
   * When provided along with currentArtifactId, renders the horizontal chain nav bar.
   */
  chain?: Artifact[];
  /**
   * WBS 14.3.x: The artifact ID currently being displayed.
   * Used to highlight the current node in the chain visualization.
   */
  currentArtifactId?: string;
}

/**
 * Render artifact-specific content HTML using switch-based dispatch.
 * Correction A: No casts — switch statement narrows discriminated union types.
 * Compile-time exhaustive for protocol Artifact union.
 *
 * @param artifact - Protocol-validated artifact
 * @returns HTML string for artifact content area
 */
export function renderArtifactContent(artifact: Artifact, knownRefs?: Set<string>): string {
  switch (artifact.artifactType) {
    case 'plan':
      // TypeScript narrows artifact to PlanArtifactType
      return renderPlanArtifact(artifact);
    case 'critique':
      // TypeScript narrows artifact to CritiqueArtifactType
      return renderCritiqueArtifact(artifact, knownRefs);
    case 'decision':
      // TypeScript narrows artifact to DecisionArtifactType
      return renderDecisionArtifact(artifact, knownRefs);
    case 'patch':
      // TypeScript narrows artifact to PatchArtifactType
      return renderPatchArtifact(artifact, knownRefs);
    default: {
      // Exhaustiveness check: compile fails when protocol adds new artifactType
      const _exhaustive: never = artifact;
      return _exhaustive;
    }
  }
}

/**
 * Compute the deterministic diff indicator text for an artifact version.
 * WBS 14.1.4: Section 2.4 contract.
 *
 * - v1 (initial) when version === 1
 * - vN (supersedes vM) when supersedesVersion present
 * - vN (missing supersedes metadata) when version > 1 and supersedesVersion absent
 */
function renderDiffIndicator(version: number, supersedesVersion: number | undefined): string {
  if (version === 1) {
    return `v${version} (initial)`;
  }
  if (supersedesVersion !== undefined) {
    return `v${version} (supersedes v${supersedesVersion})`;
  }
  return `v${version} (missing supersedes metadata)`;
}

/**
 * Render the version navigation controls HTML for the artifact header.
 * WBS 14.1.4: Section 2.3 and 2.8 contracts.
 *
 * @param artifact - The artifact being displayed (source of version/supersedesVersion)
 * @param context - Render context with versionOptions and versionListUnverified
 * @returns HTML string for version nav section inside the header
 */
function renderVersionNav(artifact: Artifact, context: RenderContext): string {
  const { versionOptions, versionListUnverified } = context;
  const currentVersion = artifact.version;

  const currentIndex = versionOptions.findIndex(opt => opt.version === currentVersion);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex !== -1 && currentIndex < versionOptions.length - 1;

  const optionsHtml = versionOptions.map(opt => {
    const selected = opt.version === currentVersion ? ' selected' : '';
    return `<option value="${opt.version}"${selected}>v${opt.version}</option>`;
  }).join('');

  const prevDisabled = hasPrev ? '' : ' disabled';
  const nextDisabled = hasNext ? '' : ' disabled';

  const diffIndicatorText = renderDiffIndicator(artifact.version, artifact.supersedesVersion);

  const unverifiedHtml = versionListUnverified === true
    ? '<span class="version-list-unverified">(version list unavailable)</span>'
    : '';

  return `
      <div class="artifact-version-nav">
        <button id="artifact-version-prev"${prevDisabled}>Previous</button>
        <select id="artifact-version-select">${optionsHtml}</select>
        <button id="artifact-version-next"${nextDisabled}>Next</button>
        <span class="artifact-diff-indicator">${diffIndicatorText}</span>
        ${unverifiedHtml}
      </div>`;
}

/**
 * Render complete artifact viewer HTML.
 * Pure function: deterministic given inputs, no VS Code types.
 *
 * WBS 14.1.4: Updated to accept RenderContext (versionOptions + knownRefs + versionListUnverified).
 * Correction E: Accepts cspSource as string, not vscode.Webview.
 * Correction D: Uses generateCsp() utility instead of hand-assembling CSP.
 *
 * @param cspSource - The CSP source for webview (from webview.cspSource)
 * @param artifact - Protocol-validated artifact
 * @param nonce - CSP nonce for inline scripts
 * @param context - Render context with version options and known refs
 * @returns Complete HTML document
 */
export function renderArtifactHtml(
  cspSource: string,
  artifact: Artifact,
  nonce: string,
  context: RenderContext = { versionOptions: [{ version: artifact.version }] }
): string {
  const contentHtml = renderArtifactContent(artifact, context.knownRefs);
  const csp = generateCsp(nonce, cspSource);
  const versionNavHtml = renderVersionNav(artifact, context);

  // WBS 14.3.x: Render chain visualization when chain + currentArtifactId provided
  const chainHtml =
    context.chain !== undefined && context.currentArtifactId !== undefined
      ? renderChainVisualization(context.chain, context.currentArtifactId)
      : '';

  // Build version options JSON for the script block (prev/next navigation)
  const versionList = context.versionOptions.map(opt => opt.version);
  const versionListJson = JSON.stringify(versionList);
  const escapedArtifactId = escapeHtml(artifact.artifactId);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <title>Artifact ${escapeHtml(artifact.artifactId)}</title>
  <style nonce="${nonce}">
    body {
      padding: 20px;
      color: var(--vscode-foreground);
      background-color: var(--vscode-editor-background);
      font-family: var(--vscode-font-family);
    }
    .artifact-container {
      max-width: 900px;
      margin: 0 auto;
    }
    .artifact-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 16px;
      margin-bottom: 24px;
      background-color: var(--vscode-editor-inactiveSelectionBackground);
      border-radius: 4px;
      flex-wrap: wrap;
    }
    .artifact-type-badge {
      padding: 4px 8px;
      background-color: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
      border-radius: 2px;
      font-size: 12px;
      text-transform: uppercase;
    }
    .artifact-id {
      flex: 1;
      font-family: monospace;
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }
    .artifact-version {
      font-size: 14px;
      font-weight: 600;
    }
    .artifact-version-nav {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
    }
    .artifact-diff-indicator {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      font-style: italic;
    }
    .version-list-unverified {
      font-size: 11px;
      color: var(--vscode-editorWarning-foreground);
    }
    .artifact-content {
      padding: 16px;
      background-color: var(--vscode-editor-background);
      border: 1px solid var(--vscode-input-border);
      border-radius: 4px;
    }
    .chain-visualization {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 8px 16px;
      margin-bottom: 16px;
      overflow-x: auto;
      white-space: nowrap;
    }
    .chain-node {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      padding: 4px 8px;
      border: 1px solid var(--vscode-input-border);
      border-radius: 4px;
      background-color: var(--vscode-editor-background);
      color: var(--vscode-foreground);
      cursor: pointer;
      font-size: 11px;
      gap: 2px;
    }
    .chain-node--current {
      border-color: var(--vscode-focusBorder);
      background-color: var(--vscode-editor-selectionBackground);
      font-weight: 600;
    }
    .chain-node__type {
      text-transform: uppercase;
      font-size: 9px;
      color: var(--vscode-descriptionForeground);
    }
    .chain-node__id {
      font-family: monospace;
    }
    .chain-node__version {
      font-size: 10px;
      color: var(--vscode-descriptionForeground);
    }
    .chain-arrow {
      color: var(--vscode-descriptionForeground);
      padding: 0 2px;
    }
    .field-label {
      font-weight: 600;
      margin-bottom: 4px;
      color: var(--vscode-foreground);
    }
    .field-value {
      margin-bottom: 16px;
      color: var(--vscode-descriptionForeground);
      white-space: pre-wrap;
    }
  </style>
</head>
<body>
  <div class="artifact-container">
    <div class="artifact-header">
      <span class="artifact-type-badge">${escapeHtml(artifact.artifactType)}</span>
      <span class="artifact-id">${escapedArtifactId}</span>
      <span class="artifact-version">v${artifact.version}</span>
      ${versionNavHtml}
    </div>
    ${chainHtml}
    <div class="artifact-content">
      ${contentHtml}
    </div>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const currentArtifactId = ${JSON.stringify(artifact.artifactId)};
    const versionList = ${versionListJson};

    // Version dropdown change handler
    const versionSelect = document.getElementById('artifact-version-select');
    if (versionSelect) {
      versionSelect.addEventListener('change', function() {
        const selectedVersion = parseInt(versionSelect.value, 10);
        vscode.postMessage({ kind: 'navigate', artifactId: currentArtifactId, version: selectedVersion });
      });
    }

    // Previous version button
    const prevBtn = document.getElementById('artifact-version-prev');
    if (prevBtn) {
      prevBtn.addEventListener('click', function() {
        if (prevBtn.disabled) return;
        const currentVersion = parseInt(versionSelect ? versionSelect.value : '0', 10);
        const currentIdx = versionList.indexOf(currentVersion);
        if (currentIdx > 0) {
          vscode.postMessage({ kind: 'navigate', artifactId: currentArtifactId, version: versionList[currentIdx - 1] });
        }
      });
    }

    // Next version button
    const nextBtn = document.getElementById('artifact-version-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', function() {
        if (nextBtn.disabled) return;
        const currentVersion = parseInt(versionSelect ? versionSelect.value : '0', 10);
        const currentIdx = versionList.indexOf(currentVersion);
        if (currentIdx !== -1 && currentIdx < versionList.length - 1) {
          vscode.postMessage({ kind: 'navigate', artifactId: currentArtifactId, version: versionList[currentIdx + 1] });
        }
      });
    }

    // Artifact reference link click handler (event delegation)
    document.addEventListener('click', function(e) {
      const el = e.target.closest('.artifact-ref-link');
      if (!el) return;
      vscode.postMessage({ kind: 'navigate', artifactId: el.dataset.artifactId, version: parseInt(el.dataset.version, 10) });
    });

    // WBS 14.3.x: Chain node click handler (event delegation)
    // Posts { kind: 'navigate', artifactId, version } — exactly 3 fields per ArtifactWebviewMessage guard.
    document.addEventListener('click', function(e) {
      const el = e.target.closest('.chain-node');
      if (!el) return;
      const artifactId = el.dataset.artifactId;
      const version = parseInt(el.dataset.artifactVersion, 10);
      if (artifactId && Number.isInteger(version) && version >= 1) {
        vscode.postMessage({ kind: 'navigate', artifactId: artifactId, version: version });
      }
    });

    // WBS 15.1.x: Patch review-and-apply button click handler (event delegation)
    document.addEventListener('click', function(e) {
      const el = e.target.closest('[data-action="review-and-apply"]');
      if (!el) return;
      const artifactId = el.dataset.artifactId;
      if (artifactId) {
        vscode.postMessage({ kind: 'review-and-apply', artifactId: artifactId });
      }
    });
  </script>
</body>
</html>
  `;
}

/**
 * Render an artifact reference as a clickable link or missing indicator.
 * WBS 14.1.3: Three rendering states: known (clickable), missing (span), unverified (clickable+class).
 * Escaping: artifactId is a string — must be escaped. version is a number — interpolated directly.
 *
 * @param ref - The artifact reference to render
 * @param knownRefs - Set of known ref keys in "artifactId@version" format; undefined = unverified
 * @returns HTML string
 */
export function renderArtifactRef(ref: ArtifactRefType, knownRefs?: Set<string>): string {
  const key = `${ref.artifactId}@${ref.version}`;
  const escapedId = escapeHtml(ref.artifactId);

  if (knownRefs === undefined) {
    // Unverified state: listSessionArtifacts failed — render as clickable but unverified
    return `<button type="button" class="artifact-ref-link artifact-ref-unverified" data-artifact-id="${escapedId}" data-version="${ref.version}">${escapedId} v${ref.version}</button>`;
  }

  if (knownRefs.has(key)) {
    // Known ref: render as clickable button
    return `<button type="button" class="artifact-ref-link" data-artifact-id="${escapedId}" data-version="${ref.version}">${escapedId} v${ref.version}</button>`;
  }

  // Missing ref: render as non-interactive span
  return `<span class="artifact-ref-missing">${escapedId} v${ref.version} (not found)</span>`;
}

/**
 * Render plan artifact content.
 * Assumes protocol-valid input from API client (Validation Ownership Gate).
 *
 * @param artifact - Plan artifact (narrowed by switch in renderArtifactContent)
 * @returns HTML string
 */
export function renderPlanArtifact(artifact: PlanArtifactType): string {
  const hypothesesHtml = artifact.hypotheses.map(h => `
    <li>
      <div class="field-label">Hypothesis: ${escapeHtml(h.statement)}</div>
      <div class="field-label">Falsification Test</div>
      <div class="field-value">${escapeHtml(h.falsification.test)}</div>
      <div class="field-label">Expected if True</div>
      <div class="field-value">${escapeHtml(h.falsification.expectedIfTrue)}</div>
      <div class="field-label">Expected if False</div>
      <div class="field-value">${escapeHtml(h.falsification.expectedIfFalse)}</div>
    </li>
  `).join('');

  const stepsHtml = artifact.steps.map((s, idx) => `
    <li>
      <div class="field-label">Step ${idx + 1}: ${escapeHtml(s.title)}</div>
      ${s.details ? `<div class="field-value">${escapeHtml(s.details)}</div>` : ''}
      ${s.produces.length > 0 ? `<div class="field-label">Produces: ${s.produces.map(escapeHtml).join(', ')}</div>` : ''}
    </li>
  `).join('');

  return `
    <div class="field-label">Problem Summary</div>
    <div class="field-value">${escapeHtml(artifact.problemSummary)}</div>
    ${artifact.assumptions.length > 0 ? `<div class="field-label">Assumptions</div><ul>${artifact.assumptions.map(a => `<li>${escapeHtml(a)}</li>`).join('')}</ul>` : ''}
    ${artifact.unknowns.length > 0 ? `<div class="field-label">Unknowns</div><ul>${artifact.unknowns.map(u => `<li>${escapeHtml(u)}</li>`).join('')}</ul>` : ''}
    <div class="field-label">Hypotheses</div>
    <ul>${hypothesesHtml}</ul>
    ${artifact.steps.length > 0 ? `<div class="field-label">Steps</div><ol>${stepsHtml}</ol>` : ''}
  `;
}

/**
 * Render critique artifact content.
 * Assumes protocol-valid input from API client (Validation Ownership Gate).
 *
 * @param artifact - Critique artifact (narrowed by switch in renderArtifactContent)
 * @returns HTML string
 */
export function renderCritiqueArtifact(artifact: CritiqueArtifactType, knownRefs?: Set<string>): string {
  const findingsHtml = artifact.findings.map(f => `
    <li>
      <div class="field-label">${escapeHtml(f.category)} (${escapeHtml(f.severity)})</div>
      <div class="field-value">${escapeHtml(f.statement)}</div>
      ${f.evidence ? `<div class="field-label">Evidence</div><div class="field-value">${escapeHtml(f.evidence)}</div>` : ''}
      ${f.recommendation ? `<div class="field-label">Recommendation</div><div class="field-value">${escapeHtml(f.recommendation)}</div>` : ''}
    </li>
  `).join('');

  return `
    <div class="field-label">Target</div>
    <div class="field-value">${renderArtifactRef(artifact.target, knownRefs)}</div>
    <div class="field-label">Summary</div>
    <div class="field-value">${escapeHtml(artifact.summary)}</div>
    <div class="field-label">Findings</div>
    <ul>${findingsHtml}</ul>
  `;
}

/**
 * Render decision artifact content.
 * Assumes protocol-valid input from API client (Validation Ownership Gate).
 *
 * @param artifact - Decision artifact (narrowed by switch in renderArtifactContent)
 * @returns HTML string
 */
export function renderDecisionArtifact(artifact: DecisionArtifactType, knownRefs?: Set<string>): string {
  const consideredHtml = artifact.considered.map(ref => `
    <li>${renderArtifactRef(ref, knownRefs)}</li>
  `).join('');

  return `
    <div class="field-label">Decision</div>
    <div class="field-value">${escapeHtml(artifact.decision)}</div>
    <div class="field-label">Rationale</div>
    <div class="field-value">${escapeHtml(artifact.rationale)}</div>
    <div class="field-label">Considered Artifacts</div>
    <ul>${consideredHtml}</ul>
    ${artifact.closesSession ? '<div class="field-label">Status: Closes Session</div>' : ''}
  `;
}

/**
 * Render patch artifact content.
 * Assumes protocol-valid input from API client (Validation Ownership Gate).
 *
 * @param artifact - Patch artifact (narrowed by switch in renderArtifactContent)
 * @returns HTML string
 */
export function renderPatchArtifact(artifact: PatchArtifactType, knownRefs?: Set<string>): string {
  const filesHtml = artifact.targetFiles.map(file => `
    <li>
      <div class="field-label">${escapeHtml(file.path)}${file.language ? ` (${escapeHtml(file.language)})` : ''}</div>
      <div class="field-value">${file.hunks.length} hunk(s)</div>
    </li>
  `).join('');

  return `
    <div class="field-label">Summary</div>
    <div class="field-value">${escapeHtml(artifact.summary)}</div>
    <div class="field-label">Applies To</div>
    <div class="field-value">${renderArtifactRef(artifact.appliesTo, knownRefs)}</div>
    <div class="field-label">Target Files</div>
    <ul>${filesHtml}</ul>
    <div class="patch-actions">
      <button type="button" class="patch-review-btn" data-action="review-and-apply" data-artifact-id="${escapeHtml(artifact.artifactId)}">Review &amp; Apply Patch</button>
    </div>
  `;
}
