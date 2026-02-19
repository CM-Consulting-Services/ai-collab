/**
 * Active editor context types for workspace context capture.
 * Extension-internal only — cursor/selection metadata is NOT included
 * in the WorkspaceContext payload sent to the service/model.
 *
 * WBS 15.2.3 — Active Editor Context
 */

/**
 * Cursor position within a document.
 */
export interface CursorPosition {
  line: number;
  character: number;
}

/**
 * Selection range within a document.
 */
export interface SelectionRange {
  start: CursorPosition;
  end: CursorPosition;
}

/**
 * A single file entry in the workspace context.
 * Mirrors the WorkspaceFile shape from the protocol package.
 */
export interface ActiveEditorFile {
  path: string;
  language: string;
  content: string;
}

/**
 * Active editor context — extension-internal only.
 * Cursor and selection data are used only for prioritization;
 * they are NOT forwarded to the service or included in WorkspaceContext.
 */
export interface ActiveEditorContext {
  file: ActiveEditorFile;
  cursor: CursorPosition;
  selection: SelectionRange | null;
}

/**
 * Error codes for context capture failures.
 */
export type CaptureErrorCode =
  | 'NO_WORKSPACE'
  | 'FILE_DISCOVERY_FAILED'
  | 'FILE_READ_ERROR'
  | 'ENCODING_ERROR'
  | 'CAPTURE_TIMEOUT';

/**
 * A capture error with a structured code and message.
 */
export interface CaptureError {
  code: CaptureErrorCode;
  message: string;
  details?: unknown;
}

/**
 * Discriminated-union result type for capture operations.
 */
export type CaptureResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: CaptureError };
