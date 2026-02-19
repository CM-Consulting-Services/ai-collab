import type { SessionType, Artifact } from '@ai-collab/protocol';

/**
 * Messages sent from webview to extension.
 * All messages must be validated at runtime using validateWebviewMessage.
 */
export type WebviewMessage =
  | { type: 'closeSession'; sessionId: string }
  | { type: 'refresh' }
  | { type: 'openArtifact'; artifactId: string }
  | { type: 'reOrchestrate'; flowId: string }; // WBS 13.4.x: Re-orchestration

/**
 * Messages sent from extension to webview.
 * Used to update webview state reactively.
 */
export type ExtensionMessage =
  | { type: 'updateSession'; session: SessionType }
  | { type: 'updateArtifacts'; artifacts: Artifact[] }
  | { type: 'error'; message: string }
  | { type: 'flowHistoryData'; htmlContent: string } // WBS 13.4.x: Flow history HTML
  | { type: 'flowHistoryError'; message: string }; // WBS 13.4.x: Flow history error

/**
 * Runtime validation for inbound webview messages.
 * Rejects messages with unknown fields to prevent injection attacks.
 *
 * @param data - Unknown data from webview postMessage
 * @returns True if data is a valid WebviewMessage
 */
export function validateWebviewMessage(data: unknown): data is WebviewMessage {
  if (typeof data !== 'object' || data === null) {
    return false;
  }

  const msg = data as Record<string, unknown>;

  // Reject unknown fields (strict validation)
  const knownFields = ['type', 'sessionId', 'artifactId', 'flowId'];
  const msgFields = Object.keys(msg);
  if (!msgFields.every(field => knownFields.includes(field))) {
    return false;
  }

  // Validate message type and required fields
  if (msg.type === 'closeSession') {
    return typeof msg.sessionId === 'string' && msgFields.length === 2;
  } else if (msg.type === 'refresh') {
    return msgFields.length === 1;
  } else if (msg.type === 'openArtifact') {
    return typeof msg.artifactId === 'string' && msgFields.length === 2;
  } else if (msg.type === 'reOrchestrate') {
    return typeof msg.flowId === 'string' && msgFields.length === 2;
  }

  return false;
}

/**
 * Messages sent from artifact webview to extension.
 * Must be validated at runtime using isArtifactWebviewMessage.
 * Correction B: Untrusted boundary requires runtime validation.
 * WBS 14.1.3: Navigate now requires explicit version for INV-6 compliance.
 * WBS 15.1.x: Added review-and-apply for patch review panel.
 */
export type ArtifactWebviewMessage =
  | { kind: 'navigate'; artifactId: string; version: number }
  | { kind: 'refresh' }
  | { kind: 'review-and-apply'; artifactId: string };

/**
 * Runtime type guard for artifact webview messages.
 * Validates message shape and rejects unknown fields.
 * Type Boundary Gate (Step 0.65): Validates untrusted input.
 * WBS 14.1.3: knownFields updated to include 'version'; navigate branch checks version.
 *
 * @param x - Unknown data from webview postMessage
 * @returns True if x is a valid ArtifactWebviewMessage
 */
export function isArtifactWebviewMessage(x: unknown): x is ArtifactWebviewMessage {
  if (typeof x !== 'object' || x === null) {
    return false;
  }

  const msg = x as Record<string, unknown>;

  // Reject unknown fields (strict validation)
  const knownFields = ['kind', 'artifactId', 'version'];
  const msgFields = Object.keys(msg);
  if (!msgFields.every(field => knownFields.includes(field))) {
    return false;
  }

  // Validate message kind and required fields
  if (msg.kind === 'navigate') {
    return (
      typeof msg.artifactId === 'string' &&
      typeof msg.version === 'number' &&
      Number.isInteger(msg.version) &&
      msg.version >= 1 &&
      msgFields.length === 3
    );
  } else if (msg.kind === 'refresh') {
    return msgFields.length === 1;
  } else if (msg.kind === 'review-and-apply') {
    // WBS 15.1.x: Patch review-and-apply message
    return typeof msg.artifactId === 'string' && msgFields.length === 2;
  }

  return false;
}
