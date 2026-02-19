import * as vscode from 'vscode';
import type { Artifact } from '@ai-collab/protocol';
import { ArtifactClient } from '../api/artifact-client.js';
import { renderArtifactHtml } from './artifact-renderer.js';
import type { RenderContext, VersionOption } from './artifact-renderer.js';
import { generateNonce } from './webview-security.js';
import { isArtifactWebviewMessage } from '../types/webview-messages.js';
import { ChainNavigator } from './chain-navigation/chain-navigator.js';

/**
 * View-layer interface for evidence context supplied to the evidence panel.
 * NOT from protocol — this is a view-layer type (Law 1: EvidenceContextData is not
 * a protocol artifact; protocol types are used inside this data structure via
 * ArtifactRefType in the panel itself).
 *
 * WBS 18.3.x: Integration hook for EvidenceContextPanel.
 */
export interface EvidenceContextData {
  /** Identifier of the verification run providing this context */
  runId: string;
  /** Ordered, pre-resolved artifact refs for the causal chain */
  artifactRefs: Array<{ artifactId: string; version: number }>;
}

/**
 * Base webview controller for artifact display.
 * Handles artifact fetching, rendering, and webview lifecycle.
 *
 * Boundary: Consumes protocol-validated artifacts from API client.
 * Displays artifacts in VS Code webview with CSP enforcement.
 * Correction B: Validates webview messages at untrusted boundary.
 * WBS 14.1.4: Tracks currentArtifactId/currentVersion for refresh;
 *             computes versionOptions from listSessionArtifacts.
 * WBS 18.3.x: Exposes optional getEvidenceContext() hook for subclasses.
 */
export class ArtifactViewerBase {
  private panel: vscode.WebviewPanel | undefined;

  /** WBS 14.1.4: Tracks the currently displayed artifact for refresh. */
  private currentArtifactId: string | undefined;

  /** WBS 14.1.4: Tracks the currently displayed version for refresh. */
  private currentVersion: number | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly artifactClient: ArtifactClient
  ) {}

  /**
   * Display artifact in webview panel.
   * WBS 14.1.4: Stores currentArtifactId/currentVersion after fetch.
   * Computes versionOptions from listSessionArtifacts; degrades gracefully on failure.
   * WBS 14.1.3: Optional version parameter routes to getArtifactVersion.
   *
   * @param artifactId - Artifact UUID
   * @param version - Optional specific version; if omitted, fetches latest
   * @throws If API client fails to fetch artifact
   */
  async show(artifactId: string, version?: number): Promise<void> {
    // Fetch artifact — use version-specific endpoint when version is provided
    const result = version !== undefined
      ? await this.artifactClient.getArtifactVersion(artifactId, version)
      : await this.artifactClient.getArtifact(artifactId);

    // Handle API client error result
    if (!result.ok) {
      throw new Error(`Failed to fetch artifact: ${result.error.message}`);
    }

    const artifact = result.data;

    // WBS 14.1.4: Store current state for refresh
    this.currentArtifactId = artifact.artifactId;
    this.currentVersion = artifact.version;

    // Build knownRefs and versionOptions by listing artifacts in this session.
    // On failure, knownRefs = undefined (unverified degradation) and
    // versionOptions degrades to single-entry for the current artifact.
    let knownRefs: Set<string> | undefined;
    let versionOptions: VersionOption[];
    let versionListUnverified: boolean;

    const listResult = await this.artifactClient.listSessionArtifacts(artifact.sessionId);
    if (listResult.ok) {
      knownRefs = new Set(listResult.data.map(a => `${a.artifactId}@${a.version}`));

      // WBS 14.1.4: Filter to this artifact's versions and sort ascending
      const matchingArtifacts = listResult.data.filter(a => a.artifactId === artifact.artifactId);
      matchingArtifacts.sort((a, b) => a.version - b.version);
      versionOptions = matchingArtifacts.map(a => ({
        version: a.version,
        supersedesVersion: a.supersedesVersion,
      }));

      // Ensure the current version is always present (defensive: if not in list)
      if (versionOptions.length === 0) {
        versionOptions = [{ version: artifact.version, supersedesVersion: artifact.supersedesVersion }];
      }

      versionListUnverified = false;
    } else {
      // WBS 14.1.4 Section 2.8: Degrade to single-entry version list
      versionOptions = [{ version: artifact.version, supersedesVersion: artifact.supersedesVersion }];
      versionListUnverified = true;
    }

    // WBS 14.3.x: Build causal chain for visualization.
    // Requires a successful session artifact list; degrades gracefully to no chain on failure.
    let chain: Artifact[] | undefined;
    if (listResult.ok) {
      const navigator = new ChainNavigator();
      const reverseIndex = ChainNavigator.buildReverseIndex(listResult.data);

      // Build an in-memory lookup for resolveForwardChain
      const artifactByRef = new Map<string, Artifact>(
        listResult.data.map(a => [`${a.artifactId}:${a.version}`, a])
      );

      // Resolve chain starting from the current artifact
      const chainRefs = await navigator.resolveForwardChain(
        artifact,
        async (ref) => artifactByRef.get(`${ref.artifactId}:${ref.version}`) ?? null
      );

      // Build ordered chain: reverse to get earlier artifacts first, add current at end
      // resolveForwardChain returns refs in "next" direction; we want earliest → current
      // Strategy: gather all artifacts in the forward chain; find predecessors via reverse index.
      // For simplicity, build the chain by prepending predecessors from the reverse index.
      const chainArtifacts: Artifact[] = [];
      let prevRef = navigator.getPreviousRef(
        { artifactId: artifact.artifactId, version: artifact.version },
        reverseIndex
      );

      // Walk backward through predecessors (bounded by chain length)
      const visited = new Set<string>();
      visited.add(`${artifact.artifactId}:${artifact.version}`);
      while (prevRef !== null) {
        const key = `${prevRef.artifactId}:${prevRef.version}`;
        if (visited.has(key)) break;
        visited.add(key);
        const prevArtifact = artifactByRef.get(key);
        if (prevArtifact === undefined) break;
        chainArtifacts.unshift(prevArtifact);
        prevRef = navigator.getPreviousRef(prevRef, reverseIndex);
      }

      // Add the current artifact
      chainArtifacts.push(artifact);

      // Append forward chain artifacts
      for (const ref of chainRefs) {
        const key = `${ref.artifactId}:${ref.version}`;
        const fwdArtifact = artifactByRef.get(key);
        if (fwdArtifact !== undefined && !visited.has(key)) {
          visited.add(key);
          chainArtifacts.push(fwdArtifact);
        }
      }

      // Only set chain when there are multiple nodes (single node has no chain context)
      chain = chainArtifacts.length > 1 ? chainArtifacts : undefined;
    }

    // Build merged render context (Section 2.7 cross-WBS contract)
    const context: RenderContext = {
      versionOptions,
      knownRefs,
      versionListUnverified,
      chain,
      currentArtifactId: artifact.artifactId,
    };

    // Create or reveal webview panel
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.One);
    } else {
      this.panel = vscode.window.createWebviewPanel(
        'artifactViewer',
        `Artifact ${artifactId.slice(0, 8)}`,
        vscode.ViewColumn.One,
        {
          enableScripts: true,
          localResourceRoots: [this.extensionUri],
        }
      );

      this.panel.onDidDispose(() => {
        this.panel = undefined;
      });

      this.panel.webview.onDidReceiveMessage(
        (message: unknown) => this.handleMessage(message),
        undefined,
        []
      );
    }

    // Render artifact HTML
    // Correction E: Pass cspSource as string, not webview object
    const nonce = generateNonce();
    const cspSource = this.panel.webview.cspSource;
    this.panel.webview.html = renderArtifactHtml(
      cspSource,
      artifact,
      nonce,
      context
    );
  }

  /**
   * Handle messages from webview.
   * Correction B: Validates messages at untrusted boundary using type guard.
   * Type Boundary Gate (Step 0.65): No casting — runtime validation required.
   *
   * @param message - Message from webview (unknown, must validate)
   */
  private handleMessage(message: unknown): void {
    // Type Boundary Gate: Validate untrusted input
    if (!isArtifactWebviewMessage(message)) {
      console.warn('Invalid artifact webview message:', message);
      return;
    }

    // Now message is typed as ArtifactWebviewMessage
    switch (message.kind) {
      case 'navigate':
        // message.artifactId and message.version are validated by isArtifactWebviewMessage
        void this.show(message.artifactId, message.version).catch((error: unknown) => {
          console.error('Artifact navigation failed:', error);
          void vscode.window.showErrorMessage('Failed to navigate to artifact');
        });
        break;
      case 'refresh':
        // WBS 14.1.4: Reload (currentArtifactId, currentVersion) — not latest-by-default
        if (this.currentArtifactId === undefined || this.currentVersion === undefined) {
          return;
        }
        void this.show(this.currentArtifactId, this.currentVersion).catch((error: unknown) => {
          console.error('Artifact refresh failed:', error);
          void vscode.window.showErrorMessage('Failed to refresh artifact');
        });
        break;
      case 'review-and-apply':
        // WBS 15.1.x: Open patch review panel for this artifact
        void Promise.resolve(vscode.commands.executeCommand('ai-collab.openPatchReview', message.artifactId)).catch((error: unknown) => {
          console.error('Patch review failed:', error);
          void vscode.window.showErrorMessage('Failed to open patch review');
        });
        break;
      default: {
        // Exhaustiveness check
        const _exhaustive: never = message;
        console.warn('Unhandled message kind:', _exhaustive);
      }
    }
  }

  /**
   * Returns evidence context data for the evidence context panel.
   * WBS 18.3.x: Optional integration hook for subclasses.
   *
   * Default implementation returns undefined (no evidence context).
   * Subclasses may override to supply run-specific context.
   *
   * This method is additive — no existing method signatures are modified.
   * All existing subclasses continue to work without changes.
   *
   * @returns EvidenceContextData or undefined if no context is available
   */
  getEvidenceContext(): EvidenceContextData | undefined {
    return undefined;
  }

  /**
   * Dispose of webview panel and resources.
   */
  dispose(): void {
    this.panel?.dispose();
    this.panel = undefined;
  }
}
