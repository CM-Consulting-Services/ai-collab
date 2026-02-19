import type { ErrorCode } from '@ai-collab/protocol';

/**
 * Error recovery guidance component.
 *
 * Maps error codes to user-facing recovery guidance.
 * Uses Partial<Record> to gracefully handle new error codes.
 * Law: Explicit Boundaries (UF-13.3-7).
 */

/**
 * Error recovery guidance mapping.
 * Uses Partial<Record> to handle new error codes gracefully.
 */
export const ERROR_GUIDANCE: Partial<Record<ErrorCode, string>> = {
  'VALIDATION_ERROR': 'Check your input and try again. Ensure all required fields are provided.',
  'NOT_FOUND': 'The requested resource was not found. Verify the ID and try again.',
  'CONFLICT': 'A conflict occurred. Another operation may be in progress.',
  'INTERNAL_ERROR': 'An internal error occurred. Try again in a moment.',
  'SESSION_CLOSED': 'The session has been closed. Create a new session to continue.',
  'REFERENCE_INVALID': 'The referenced artifact is invalid. Check the artifact ID and version.',
  'VERSION_CONFLICT': 'Version conflict detected. Refresh and try again.',
  'ORCHESTRATION_IN_PROGRESS': 'Wait for the current orchestration flow to complete or cancel it.',
  'PROVIDER_UNAVAILABLE': 'Check provider credentials and service status.',
  'BUDGET_EXCEEDED': 'Reduce context size or wait before retrying.',
  'ORCHESTRATION_TIMEOUT': 'Simplify the problem or reduce context size.',
  'BACKPRESSURE_EXCEEDED': 'Event stream is overloaded. Close and reopen the progress view to reconnect.'
};

/**
 * Error title mapping.
 * Uses Partial<Record> to handle new error codes gracefully.
 */
export const ERROR_TITLES: Partial<Record<ErrorCode, string>> = {
  'VALIDATION_ERROR': 'Validation Error',
  'NOT_FOUND': 'Not Found',
  'CONFLICT': 'Conflict',
  'INTERNAL_ERROR': 'Internal Error',
  'SESSION_CLOSED': 'Session Closed',
  'REFERENCE_INVALID': 'Invalid Reference',
  'VERSION_CONFLICT': 'Version Conflict',
  'ORCHESTRATION_IN_PROGRESS': 'Flow Already Running',
  'PROVIDER_UNAVAILABLE': 'Provider Unavailable',
  'BUDGET_EXCEEDED': 'Budget Exceeded',
  'ORCHESTRATION_TIMEOUT': 'Flow Timeout',
  'BACKPRESSURE_EXCEEDED': 'Stream Overloaded'
};

/**
 * Get recovery guidance for an error code.
 * Returns fallback message for unknown error codes.
 *
 * @param errorCode - Protocol error code (string)
 * @returns User-facing recovery guidance
 */
export function getErrorGuidance(errorCode: string): string {
  return ERROR_GUIDANCE[errorCode as ErrorCode] ?? 'An error occurred. Check the output channel for details.';
}

/**
 * Get short error title for display.
 * Returns fallback title for unknown error codes.
 *
 * @param errorCode - Protocol error code (string)
 * @returns Short error title
 */
export function getErrorTitle(errorCode: string): string {
  return ERROR_TITLES[errorCode as ErrorCode] ?? 'Error';
}
